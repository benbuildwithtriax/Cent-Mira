from datetime import timedelta

from flask import current_app, request
from sqlalchemy import func
from sqlalchemy.orm import selectinload

from app.blueprints.admin import admin_bp
from app.extensions import db
from app.models import Category, Order, OrderItem, Product, ProductVariant, User
from app.services import orders as order_service
from app.utils.api import ok
from app.utils.common import utcnow

PAID = ("paid",)


def _paid_revenue(start=None, end=None):
    query = db.session.query(func.coalesce(func.sum(Order.total), 0), func.count(Order.id)).filter(
        Order.payment_status.in_(PAID), Order.status != "cancelled")
    if start:
        query = query.filter(Order.paid_at >= start)
    if end:
        query = query.filter(Order.paid_at < end)
    return query.one()


def _change(current, previous):
    if not previous:
        return None
    return round((current - previous) / previous * 100, 1)


def low_stock_query():
    threshold = current_app.config["LOW_STOCK_THRESHOLD"]
    return (
        ProductVariant.query.join(Product)
        .filter(Product.status == "active", ProductVariant.is_active.is_(True),
                ProductVariant.stock_on_hand - ProductVariant.stock_reserved <= threshold)
        .order_by((ProductVariant.stock_on_hand - ProductVariant.stock_reserved).asc(), ProductVariant.id)
    )


def variant_row(variant):
    return {
        **variant.to_dict(admin=True),
        "product": {"id": variant.product.id, "name": variant.product.name, "slug": variant.product.slug,
                    "status": variant.product.status,
                    "image": variant.product.images[0].to_dict() if variant.product.images else None},
    }


@admin_bp.get("/dashboard")
def dashboard():
    order_service.expire_stale_orders()
    days = request.args.get("days", default=30, type=int)
    days = days if days in (7, 30, 90) else 30
    now = utcnow()
    start = (now - timedelta(days=days - 1)).replace(hour=0, minute=0, second=0, microsecond=0)
    previous_start = start - timedelta(days=days)

    revenue, paid_orders = _paid_revenue(start)
    previous_revenue, previous_paid = _paid_revenue(previous_start, start)
    all_revenue, _ = _paid_revenue()
    orders_in_range = Order.query.filter(Order.created_at >= start).count()
    orders_before = Order.query.filter(Order.created_at >= previous_start, Order.created_at < start).count()
    customers = User.query.filter_by(role="customer")
    new_customers = customers.filter(User.created_at >= start).count()

    # Daily series, with empty days filled in so charts have a continuous axis.
    day = func.date(Order.paid_at)
    rows = (
        db.session.query(day, func.sum(Order.total), func.count(Order.id))
        .filter(Order.payment_status.in_(PAID), Order.status != "cancelled", Order.paid_at >= start)
        .group_by(day).all()
    )
    by_day = {str(d): (int(total), count) for d, total, count in rows}
    series = []
    for offset in range(days):
        key = (start + timedelta(days=offset)).date().isoformat()
        total, count = by_day.get(key, (0, 0))
        series.append({"date": key, "revenue": total, "orders": count})

    paid_items = (
        db.session.query(OrderItem).join(Order)
        .filter(Order.payment_status.in_(PAID), Order.status != "cancelled", Order.paid_at >= start)
    )
    best = (
        paid_items.with_entities(OrderItem.product_id, OrderItem.product_name,
                                 func.sum(OrderItem.quantity).label("units"),
                                 func.sum(OrderItem.line_total).label("revenue"))
        .group_by(OrderItem.product_id, OrderItem.product_name)
        .order_by(func.sum(OrderItem.quantity).desc()).limit(6).all()
    )
    by_category = (
        paid_items.join(Product, Product.id == OrderItem.product_id).join(Category, Category.id == Product.category_id)
        .with_entities(Category.name, func.sum(OrderItem.line_total))
        .group_by(Category.name).order_by(func.sum(OrderItem.line_total).desc()).all()
    )
    statuses = dict(db.session.query(Order.status, func.count(Order.id)).group_by(Order.status).all())
    repeat = (
        db.session.query(Order.email).filter(Order.status != "cancelled")
        .group_by(Order.email).having(func.count(Order.id) > 1).count()
    )
    recent = Order.query.options(selectinload(Order.items)).order_by(Order.created_at.desc()).limit(8).all()
    low_stock = low_stock_query().options(selectinload(ProductVariant.product).selectinload(Product.images))

    return ok({
        "range_days": days,
        "period": {
            "revenue": int(revenue),
            "revenue_change": _change(int(revenue), int(previous_revenue)),
            "orders": orders_in_range,
            "orders_change": _change(orders_in_range, orders_before),
            "paid_orders": paid_orders,
            "average_order_value": int(revenue) // paid_orders if paid_orders else 0,
            "average_order_change": _change(
                int(revenue) // paid_orders if paid_orders else 0,
                int(previous_revenue) // previous_paid if previous_paid else 0),
            "new_customers": new_customers,
        },
        "totals": {
            "revenue": int(all_revenue),
            "orders": Order.query.count(),
            "awaiting_payment": Order.query.filter_by(status="pending").count(),
            "to_fulfil": Order.query.filter(Order.status == "confirmed",
                                            Order.fulfilment_status.in_(["unfulfilled", "packed"])).count(),
            "in_transit": Order.query.filter_by(status="confirmed", fulfilment_status="shipped").count(),
            "completed": Order.query.filter_by(status="completed").count(),
            "cancelled": Order.query.filter_by(status="cancelled").count(),
            "refunds_due": Order.query.filter_by(payment_status="refund_pending").count(),
            "customers": customers.count(),
            "repeat_customers": repeat,
            "products": Product.query.filter(Product.status != "archived").count(),
            "active_products": Product.query.filter_by(status="active").count(),
            "low_stock": low_stock_query().count(),
        },
        "series": series,
        "best_sellers": [
            {"product_id": pid, "name": name, "units": int(units), "revenue": int(rev)} for pid, name, units, rev in best
        ],
        "revenue_by_category": [{"category": name, "revenue": int(rev)} for name, rev in by_category],
        "orders_by_status": {status: statuses.get(status, 0)
                             for status in ("pending", "confirmed", "on_hold", "completed", "cancelled")},
        "recent_orders": [o.summary_dict() for o in recent],
        "low_stock": [variant_row(v) for v in low_stock.limit(8).all()],
        "low_stock_threshold": current_app.config["LOW_STOCK_THRESHOLD"],
    })
