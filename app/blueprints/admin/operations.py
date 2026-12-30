"""Orders, customers and inventory."""
import csv
import io
from datetime import datetime, timedelta

from flask import Response, request
from sqlalchemy import func, or_
from sqlalchemy.orm import selectinload

from app.blueprints.admin import admin_bp
from app.blueprints.admin.dashboard import low_stock_query, variant_row
from app.extensions import db
from app.models import InventoryTransaction, Order, Product, ProductVariant, User
from app.models.order import FULFILMENT_STATUSES, ORDER_STATUSES, PAYMENT_STATUSES
from app.services import inventory
from app.services import orders as order_service
from app.utils.api import ApiError, json_body, ok, paginate
from app.utils.auth import current_user
from app.utils.common import iso
from app.utils.validation import V


def _actor():
    user = current_user()
    return f"admin:{user.id} {user.name}"


def _csv_response(filename, header, rows):
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(header)
    # Prefix cells that a spreadsheet would treat as a formula (CSV injection).
    writer.writerows([[f"'{c}" if isinstance(c, str) and c[:1] in "=+-@" else c for c in row] for row in rows])
    return Response(buffer.getvalue(), mimetype="text/csv",
                    headers={"Content-Disposition": f'attachment; filename="{filename}"'})


# ---------------------------------------------------------------- orders
def _order(number):
    order = Order.query.filter_by(number=number.upper()).first()
    if not order:
        raise ApiError(404, "not_found", "We could not find that order.")
    return order


def _orders_query():
    query = Order.query
    term = (request.args.get("q") or "").strip()
    if term:
        like = f"%{term}%"
        query = query.filter(or_(Order.number.ilike(like), Order.email.ilike(like), Order.customer_name.ilike(like),
                                 Order.phone.ilike(like)))
    for arg, column, allowed in (("status", Order.status, ORDER_STATUSES),
                                 ("payment_status", Order.payment_status, PAYMENT_STATUSES),
                                 ("fulfilment_status", Order.fulfilment_status, FULFILMENT_STATUSES)):
        value = request.args.get(arg)
        if value in allowed:
            query = query.filter(column == value)
    if request.args.get("view") == "to_fulfil":
        query = query.filter(Order.status == "confirmed", Order.fulfilment_status.in_(["unfulfilled", "packed"]))
    for arg, op in (("from", "ge"), ("to", "lt")):
        raw = request.args.get(arg)
        if raw:
            try:
                day = datetime.strptime(raw, "%Y-%m-%d")
            except ValueError:
                raise ApiError(400, "validation_error", "Dates must look like 2026-01-31.")
            query = query.filter(Order.created_at >= day if op == "ge" else Order.created_at < day + timedelta(days=1))
    if request.args.get("user_id", type=int):
        query = query.filter(Order.user_id == request.args.get("user_id", type=int))
    return query.order_by(Order.created_at.desc(), Order.id.desc())


@admin_bp.get("/orders")
def admin_orders():
    order_service.expire_stale_orders()
    items, meta = paginate(_orders_query().options(selectinload(Order.items)), lambda o: o.summary_dict(), 20, 100)
    return ok(items, meta=meta)


@admin_bp.get("/orders/export.csv")
def export_orders():
    rows = [
        [o.number, iso(o.created_at), o.customer_name, o.email, o.phone, o.status, o.payment_status,
         o.fulfilment_status, o.payment_method, o.subtotal / 100, o.discount_total / 100, o.shipping_total / 100,
         o.total / 100, o.coupon_code or "", o.ship_city, o.ship_state]
        for o in _orders_query().limit(5000)
    ]
    return _csv_response("cent-mira-orders.csv", [
        "Order", "Placed", "Customer", "Email", "Phone", "Status", "Payment", "Fulfilment", "Method",
        "Subtotal (NGN)", "Discount (NGN)", "Shipping (NGN)", "Total (NGN)", "Coupon", "City", "State"], rows)


@admin_bp.get("/orders/<number>")
def admin_order(number):
    order = _order(number)
    data = order.to_dict(admin=True)
    if order.user_id:
        others = Order.query.filter(Order.user_id == order.user_id, Order.status != "cancelled").count()
        data["customer"] = {"id": order.user_id, "order_count": others}
    else:
        data["customer"] = None
    return ok(data)


@admin_bp.post("/orders/<number>/status")
def admin_order_status(number):
    order = _order(number)
    v = V(json_body())
    status = v.string("status", required=True, choices=ORDER_STATUSES)
    reason = v.string("reason", max_len=200)
    v.done()
    order_service.set_status(order, status, _actor(), user=current_user(), reason=reason)
    db.session.commit()
    return ok(order.to_dict(admin=True), message="Order updated.")


@admin_bp.post("/orders/<number>/fulfilment")
def admin_order_fulfilment(number):
    order = _order(number)
    v = V(json_body())
    status = v.string("status", required=True, choices=FULFILMENT_STATUSES)
    carrier = v.string("carrier", max_len=80)
    tracking = v.string("tracking_number", max_len=80)
    v.done()
    order_service.set_fulfilment(order, status, _actor(), carrier=carrier, tracking_number=tracking)
    db.session.commit()
    return ok(order.to_dict(admin=True), message="Fulfilment updated.")


@admin_bp.post("/orders/<number>/mark-paid")
def admin_order_mark_paid(number):
    """Record cash/transfer collected for a pay-on-delivery order."""
    order = _order(number)
    if order.payment_method != "pay_on_delivery":
        raise ApiError(409, "invalid_transition", "Online orders are marked paid by the payment gateway only.")
    if order.status == "cancelled" or not order_service.mark_paid(order):
        raise ApiError(409, "invalid_transition", "This order cannot be marked as paid.")
    db.session.commit()
    return ok(order.to_dict(admin=True), message="Payment recorded.")


@admin_bp.post("/orders/<number>/refund")
def admin_order_refund(number):
    """Track a refund issued through the payment provider's dashboard or by transfer."""
    order = _order(number)
    v = V(json_body())
    amount = v.integer("amount", min_value=1)
    restock = v.boolean("restock", default=False)
    note = v.string("note", max_len=200)
    v.done()
    order_service.record_refund(order, _actor(), amount=amount, restock=restock, note=note, user=current_user())
    db.session.commit()
    return ok(order.to_dict(admin=True), message="Refund recorded.")


@admin_bp.post("/orders/<number>/note")
def admin_order_note(number):
    order = _order(number)
    v = V(json_body())
    note = v.string("note", required=True, max_len=1000)
    v.done()
    order.admin_note = note
    order_service.add_event(order, "note", f"Note: {note[:230]}", actor=_actor(), public=False)
    db.session.commit()
    return ok(order.to_dict(admin=True), message="Note saved.")


# ---------------------------------------------------------------- customers
def _customer_stats():
    return (
        db.session.query(
            Order.user_id.label("user_id"),
            func.count(Order.id).label("orders"),
            func.coalesce(func.sum(Order.total), 0).label("spent"),
            func.max(Order.created_at).label("last_order"),
        )
        .filter(Order.status != "cancelled", Order.user_id.isnot(None))
        .group_by(Order.user_id).subquery()
    )


def _customer_row(user, orders, spent, last_order):
    return {**user.to_dict(), "is_active": user.is_active, "order_count": orders or 0, "total_spent": int(spent or 0),
            "last_order_at": iso(last_order), "is_repeat": (orders or 0) > 1, "last_login_at": iso(user.last_login_at)}


@admin_bp.get("/customers")
def admin_customers():
    stats = _customer_stats()
    query = db.session.query(User, stats.c.orders, stats.c.spent, stats.c.last_order).outerjoin(
        stats, stats.c.user_id == User.id)
    term = (request.args.get("q") or "").strip()
    if term:
        like = f"%{term}%"
        query = query.filter(or_(User.name.ilike(like), User.email.ilike(like), User.phone.ilike(like)))
    segment = request.args.get("segment")
    if segment == "repeat":
        query = query.filter(stats.c.orders > 1)
    elif segment == "new":
        query = query.filter(or_(stats.c.orders.is_(None), stats.c.orders == 0))
    elif segment == "admins":
        query = query.filter(User.role == "admin")
    elif segment == "disabled":
        query = query.filter(User.is_active.is_(False))
    sort = {"spent": func.coalesce(stats.c.spent, 0).desc(), "orders": func.coalesce(stats.c.orders, 0).desc()}.get(
        request.args.get("sort"), User.created_at.desc())
    items, meta = paginate(query.order_by(sort, User.id.desc()), lambda row: _customer_row(*row), 20, 100)
    return ok(items, meta=meta)


@admin_bp.get("/customers/<int:user_id>")
def admin_customer(user_id):
    stats = _customer_stats()
    row = (
        db.session.query(User, stats.c.orders, stats.c.spent, stats.c.last_order)
        .outerjoin(stats, stats.c.user_id == User.id).filter(User.id == user_id).first()
    )
    if not row:
        raise ApiError(404, "not_found", "We could not find that customer.")
    user = row[0]
    orders = (Order.query.filter_by(user_id=user.id).options(selectinload(Order.items))
              .order_by(Order.created_at.desc()).limit(50).all())
    return ok({**_customer_row(*row), "addresses": [a.to_dict() for a in user.addresses],
               "orders": [o.summary_dict() for o in orders]})


@admin_bp.patch("/customers/<int:user_id>")
def admin_update_customer(user_id):
    """Enable/disable an account or change its role. Admins cannot demote or disable themselves."""
    user = db.session.get(User, user_id)
    if not user:
        raise ApiError(404, "not_found", "We could not find that customer.")
    v = V(json_body())
    active = v.boolean("is_active")
    role = v.string("role", choices=["customer", "admin"])
    v.done()
    if user.id == current_user().id and (active is False or (role and role != "admin")):
        raise ApiError(409, "self_change", "You cannot disable or demote your own account.")
    if active is not None and active != user.is_active:
        user.is_active = active
        user.token_version += 1  # ends every session of a disabled account
    if role and role != user.role:
        user.role = role
        user.token_version += 1
    db.session.commit()
    return admin_customer(user.id)


# ---------------------------------------------------------------- inventory
def _inventory_query():
    query = ProductVariant.query.join(Product).filter(Product.status != "archived").options(
        selectinload(ProductVariant.product).selectinload(Product.images))
    term = (request.args.get("q") or "").strip()
    if term:
        like = f"%{term}%"
        query = query.filter(or_(Product.name.ilike(like), ProductVariant.sku.ilike(like)))
    level = request.args.get("level")
    if level == "low":
        query = query.filter(ProductVariant.id.in_(low_stock_query().with_entities(ProductVariant.id)))
    elif level == "out":
        query = query.filter(ProductVariant.stock_on_hand - ProductVariant.stock_reserved <= 0)
    return query.order_by(Product.name, ProductVariant.position, ProductVariant.id)


@admin_bp.get("/inventory")
def admin_inventory():
    items, meta = paginate(_inventory_query(), variant_row, 30, 200)
    units, value = db.session.query(
        func.coalesce(func.sum(ProductVariant.stock_on_hand), 0),
        func.coalesce(func.sum(ProductVariant.stock_on_hand
                               * func.coalesce(ProductVariant.price_override, Product.price)), 0),
    ).join(Product).filter(Product.status != "archived").one()
    meta["summary"] = {
        "units_on_hand": int(units),
        "retail_value": int(value),
        "reserved": int(db.session.query(func.coalesce(func.sum(ProductVariant.stock_reserved), 0)).scalar()),
        "low_stock": low_stock_query().count(),
        "out_of_stock": low_stock_query().filter(
            ProductVariant.stock_on_hand - ProductVariant.stock_reserved <= 0).count(),
    }
    return ok(items, meta=meta)


@admin_bp.get("/inventory/export.csv")
def export_inventory():
    rows = [[v.product.name, v.sku, v.color, v.size, v.stock_on_hand, v.stock_reserved, v.available,
             v.price / 100, v.product.status] for v in _inventory_query().limit(10000)]
    return _csv_response("cent-mira-inventory.csv", [
        "Product", "SKU", "Colour", "Size", "On hand", "Reserved", "Available", "Price (NGN)", "Status"], rows)


@admin_bp.post("/inventory/<int:variant_id>/adjust")
def adjust_inventory(variant_id):
    variant = db.session.get(ProductVariant, variant_id)
    if not variant:
        raise ApiError(404, "not_found", "We could not find that variant.")
    v = V(json_body())
    delta = v.integer("delta", min_value=-1_000_000, max_value=1_000_000)
    set_to = v.integer("set_to", min_value=0, max_value=1_000_000)
    note = v.string("note", max_len=200)
    v.done()
    if (delta is None) == (set_to is None):
        raise ApiError(422, "validation_error", "Send either delta or set_to.")
    change = delta if delta is not None else set_to - variant.stock_on_hand
    if change == 0:
        raise ApiError(422, "validation_error", "That would not change the stock level.")
    inventory.adjust(variant, change, user=current_user(), note=note)
    db.session.commit()
    return ok(variant_row(variant), message="Stock updated.")


@admin_bp.get("/inventory/transactions")
def inventory_transactions():
    query = InventoryTransaction.query.options(
        selectinload(InventoryTransaction.variant).selectinload(ProductVariant.product),
        selectinload(InventoryTransaction.order), selectinload(InventoryTransaction.user))
    if request.args.get("variant_id", type=int):
        query = query.filter_by(variant_id=request.args.get("variant_id", type=int))
    if request.args.get("type"):
        query = query.filter_by(type=request.args["type"])
    items, meta = paginate(query.order_by(InventoryTransaction.id.desc()), lambda t: t.to_dict(), 30, 100)
    return ok(items, meta=meta)
