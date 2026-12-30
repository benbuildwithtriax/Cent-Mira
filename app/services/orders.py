"""Order lifecycle.

State model
-----------
status      pending ──payment verified / pay-on-delivery──▶ confirmed ──delivered──▶ completed
            pending | confirmed | on_hold ──▶ cancelled        confirmed ◀──▶ on_hold
payment     pending ──▶ paid | failed      failed ──retry──▶ pending
            paid ──▶ refund_pending ──▶ refunded
fulfilment  unfulfilled ──▶ packed ──▶ shipped ──▶ delivered      (order must be confirmed)
stock       reserved ──▶ committed (paid)      reserved ──▶ released (unpaid cancel/expiry)
            committed ──▶ restored (paid order cancelled or returned)
"""
import secrets
from datetime import timedelta

from flask import current_app
from sqlalchemy import update

from app.extensions import db
from app.models import Address, Coupon, Order, OrderEvent, OrderItem, Payment, Product, ShippingMethod
from app.services import cart as cart_service
from app.services import email, inventory, pricing
from app.services.settings import NIGERIAN_STATES, get_setting
from app.utils.api import ApiError
from app.utils.common import random_token, utcnow
from app.utils.validation import V

STATUS_TRANSITIONS = {
    "pending": {"confirmed", "cancelled"},
    "confirmed": {"on_hold", "completed", "cancelled"},
    "on_hold": {"confirmed", "cancelled"},
    "completed": set(),
    "cancelled": set(),
}
FULFILMENT_ORDER = ["unfulfilled", "packed", "shipped", "delivered"]
NUMBER_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"


def add_event(order, type_, message, actor="system", public=True):
    order.events.append(OrderEvent(type=type_, message=message, actor=actor, is_public=public))


def _new_number():
    while True:
        number = "CM-" + "".join(secrets.choice(NUMBER_ALPHABET) for _ in range(8))
        if not Order.query.filter_by(number=number).first():
            return number


def _sorted_items(order):
    # A stable lock order prevents deadlocks when two orders touch the same variants.
    return sorted((i for i in order.items if i.variant_id), key=lambda i: i.variant_id)


def _variant(item):
    from app.models import ProductVariant

    return db.session.get(ProductVariant, item.variant_id)


# ---------------------------------------------------------------- checkout
def validate_checkout(data, user):
    v = V(data)
    v.email("email")
    v.phone("phone", required=True)
    v.string("full_name", required=True, max_len=80, min_len=2)
    v.string("line1", required=True, max_len=160, min_len=3)
    v.string("line2", max_len=160)
    v.string("city", required=True, max_len=80)
    v.string("state", required=True, choices=NIGERIAN_STATES)
    v.integer("shipping_method_id", required=True, min_value=1)
    v.string("payment_method", required=True, choices=["online", "pay_on_delivery"])
    v.string("note", max_len=500)
    v.string("idempotency_key", max_len=64)
    v.boolean("save_address", default=False)
    return v.done()


def place_order(cart, user, data):
    clean = validate_checkout(data, user)
    key = clean.get("idempotency_key")
    if key:
        existing = Order.query.filter_by(idempotency_key=key).first()
        if existing:
            return existing, False

    if not cart or not cart.items:
        raise ApiError(409, "cart_empty", "Your bag is empty.")

    method = db.session.get(ShippingMethod, clean["shipping_method_id"])
    if not method or not method.is_active or not method.serves(clean["state"]):
        raise ApiError(422, "validation_error", "Please check the highlighted fields.",
                       fields={"shipping_method_id": "That delivery option is not available for your state."})

    store = get_setting("store")
    if clean["payment_method"] == "pay_on_delivery":
        allowed = store.get("pay_on_delivery_states") or []
        if not store.get("pay_on_delivery_enabled") or (allowed and clean["state"] not in allowed):
            raise ApiError(422, "validation_error", "Please check the highlighted fields.",
                           fields={"payment_method": "Pay on delivery is not available for this address."})

    lines, problems = [], []
    for item in cart.items:
        variant = item.variant
        product = variant.product
        if not variant.is_active or product.status != "active" or variant.available <= 0:
            problems.append(f"{product.name} ({variant.label}) is sold out.")
        elif item.quantity > variant.available:
            problems.append(f"Only {variant.available} left of {product.name} ({variant.label}).")
        lines.append((item, variant, product))
    if problems:
        raise ApiError(409, "stock_changed", "Some items in your bag are no longer available.",
                       extra={"problems": problems})

    subtotal = sum(variant.price * item.quantity for item, variant, _ in lines)
    coupon = None
    if cart.coupon_code:
        coupon = pricing.find_coupon(cart.coupon_code)
        problem = pricing.coupon_problem(coupon, subtotal, email=clean["email"], user=user)
        if problem:
            raise ApiError(409, "coupon_invalid", problem)
    sums = pricing.totals(subtotal, coupon, method)

    order = Order(
        number=_new_number(),
        user_id=user.id if user else None,
        access_token=random_token(24),
        idempotency_key=key,
        email=clean["email"],
        phone=clean["phone"],
        customer_name=clean["full_name"],
        payment_method=clean["payment_method"],
        coupon_id=coupon.id if coupon else None,
        coupon_code=coupon.code if coupon else None,
        ship_name=clean["full_name"],
        ship_phone=clean["phone"],
        ship_line1=clean["line1"],
        ship_line2=clean.get("line2"),
        ship_city=clean["city"],
        ship_state=clean["state"],
        shipping_method_id=method.id,
        shipping_method_name=method.name,
        shipping_eta=method.eta,
        customer_note=clean.get("note"),
        **sums,
    )
    for item, variant, product in lines:
        image = next((img for img in product.images if img.color == variant.color), None) or (
            product.images[0] if product.images else None
        )
        order.items.append(
            OrderItem(
                product_id=product.id, variant_id=variant.id, product_name=product.name,
                product_slug=product.slug, sku=variant.sku, size=variant.size, color=variant.color,
                image_url=(image.sizes or {}).get("480", image.url) if image else None,
                unit_price=variant.price, quantity=item.quantity, line_total=variant.price * item.quantity,
            )
        )
    db.session.add(order)
    db.session.flush()

    # Reserve stock: all or nothing. A failed conditional UPDATE means someone else got there first.
    for item in _sorted_items(order):
        if not inventory.reserve(_variant(item), item.quantity, order):
            db.session.rollback()
            raise ApiError(409, "stock_changed", "Some items in your bag just sold out.",
                           extra={"problems": [f"{item.product_name} ({item.color} / {item.size}) just sold out."]})

    if coupon and not _claim_coupon(order, coupon):
        db.session.rollback()
        raise ApiError(409, "coupon_invalid", "That code has reached its usage limit.")

    add_event(order, "placed", "Order placed.", actor="customer")
    if order.payment_method == "pay_on_delivery":
        _commit_stock(order)
        order.status = "confirmed"
        add_event(order, "confirmed", "Order confirmed — payment will be collected on delivery.")
    else:
        minutes = current_app.config["ORDER_RESERVATION_MINUTES"]
        order.reserved_until = utcnow() + timedelta(minutes=minutes)

    if user and clean.get("save_address"):
        _save_address(user, clean)

    for item in list(cart.items):
        cart.items.remove(item)
    cart.coupon_code = None
    db.session.commit()

    if order.payment_method == "pay_on_delivery":
        email.send_order_confirmation(order)
    return order, True


def _save_address(user, clean):
    same = Address.query.filter_by(user_id=user.id, line1=clean["line1"], city=clean["city"]).first()
    if same:
        return
    first = not user.addresses
    user.addresses.append(
        Address(
            label="Home" if first else "Other", full_name=clean["full_name"], phone=clean["phone"],
            line1=clean["line1"], line2=clean.get("line2"), city=clean["city"], state=clean["state"],
            is_default=first,
        )
    )


def _claim_coupon(order, coupon):
    result = db.session.execute(
        update(Coupon)
        .where(Coupon.id == coupon.id, (Coupon.usage_limit.is_(None)) | (Coupon.used_count < Coupon.usage_limit))
        .values(used_count=Coupon.used_count + 1)
        .execution_options(synchronize_session=False)
    )
    order.coupon_claimed = result.rowcount == 1
    return order.coupon_claimed


def _release_coupon(order):
    if order.coupon_claimed and order.coupon_id:
        db.session.execute(
            update(Coupon)
            .where(Coupon.id == order.coupon_id, Coupon.used_count > 0)
            .values(used_count=Coupon.used_count - 1)
            .execution_options(synchronize_session=False)
        )
        order.coupon_claimed = False


# ---------------------------------------------------------------- stock movements
def _commit_stock(order):
    for item in _sorted_items(order):
        variant = _variant(item)
        if variant and not inventory.commit_sale(variant, item.quantity, order):
            raise RuntimeError(f"Reservation missing for order {order.number} item {item.id}")
        if item.product_id:
            db.session.execute(
                update(Product).where(Product.id == item.product_id)
                .values(sold_count=Product.sold_count + item.quantity)
                .execution_options(synchronize_session=False)
            )
    order.stock_state = "committed"


def _release_stock(order, note=None):
    for item in _sorted_items(order):
        variant = _variant(item)
        if variant:
            inventory.release(variant, item.quantity, order, note=note)
    order.stock_state = "released"


def _restore_stock(order, user=None, note=None):
    for item in _sorted_items(order):
        variant = _variant(item)
        if variant:
            inventory.restock(variant, item.quantity, order, user=user, note=note)
        if item.product_id:
            db.session.execute(
                update(Product).where(Product.id == item.product_id, Product.sold_count >= item.quantity)
                .values(sold_count=Product.sold_count - item.quantity)
                .execution_options(synchronize_session=False)
            )
    order.stock_state = "restored"


def _rereserve(order):
    """Try to win stock back for an order whose reservation had already been released."""
    try:
        with db.session.begin_nested():
            for item in _sorted_items(order):
                variant = _variant(item)
                if not variant or not inventory.reserve(variant, item.quantity, order):
                    raise LookupError
    except LookupError:
        return False
    order.stock_state = "reserved"
    return True


# ---------------------------------------------------------------- payment outcome
def mark_paid(order, source="payment"):
    """Idempotent: safe to call from the redirect verification and the webhook at the same time."""
    now = utcnow()
    result = db.session.execute(
        update(Order)
        .where(Order.id == order.id, Order.payment_status.in_(["pending", "failed"]))
        .values(payment_status="paid", paid_at=now)
        .execution_options(synchronize_session=False)
    )
    if result.rowcount != 1:
        return False
    db.session.refresh(order)

    if order.payment_method == "pay_on_delivery":
        add_event(order, "paid", "Payment collected on delivery.")
        return True

    if order.status == "cancelled" or order.stock_state == "released":
        # Money arrived after the reservation window closed.
        if _rereserve(order):
            order.cancelled_at = None
            order.cancel_reason = None
        else:
            order.status = "cancelled"
            order.payment_status = "refund_pending"
            add_event(order, "refund_required",
                      "Payment arrived after the reservation expired and the items had sold out. A refund is due.",
                      public=False)
            add_event(order, "paid", "Payment received. Unfortunately your items sold out — a full refund is on its way.")
            return True

    _commit_stock(order)
    order.status = "confirmed"
    order.reserved_until = None
    add_event(order, "paid", "Payment received — your order is confirmed.")
    email.send_order_confirmation(order)
    return True


def mark_payment_failed(order, reason):
    if order.payment_status == "pending" and order.status == "pending":
        order.payment_status = "failed"
        add_event(order, "payment_failed", f"Payment attempt failed{': ' + reason if reason else ''}.")


# ---------------------------------------------------------------- cancellation / expiry
def cancel_order(order, actor="system", reason=None, user=None):
    if not order.can_cancel:
        raise ApiError(409, "invalid_transition", "This order can no longer be cancelled.")
    if order.stock_state == "reserved":
        _release_stock(order, note=reason)
    elif order.stock_state == "committed":
        _restore_stock(order, user=user, note=reason or "Order cancelled")
    _release_coupon(order)
    for payment in order.payments:
        if payment.status == "initialized":
            payment.status = "abandoned"
    if order.payment_status == "paid":
        order.payment_status = "refund_pending"
    order.status = "cancelled"
    order.cancelled_at = utcnow()
    order.cancel_reason = (reason or "")[:255] or None
    add_event(order, "cancelled", "Order cancelled." + (f" {reason}" if reason else ""), actor=actor)
    if order.payment_status == "refund_pending":
        add_event(order, "refund_pending", "Your refund is being processed.")


def expire_stale_orders():
    """Release stock held by unpaid online orders whose reservation window has passed."""
    stale = Order.query.filter(
        Order.status == "pending",
        Order.payment_method == "online",
        Order.payment_status.in_(["pending", "failed"]),
        Order.reserved_until.isnot(None),
        Order.reserved_until < utcnow(),
    ).all()
    for order in stale:
        cancel_order(order, reason="Payment was not completed in time.")
    if stale:
        db.session.commit()
    return len(stale)


# ---------------------------------------------------------------- admin transitions
def set_status(order, new_status, actor, user=None, reason=None):
    if new_status == order.status:
        return
    if new_status not in STATUS_TRANSITIONS.get(order.status, set()):
        raise ApiError(409, "invalid_transition", f"An order cannot move from {order.status} to {new_status}.")
    if new_status == "cancelled":
        return cancel_order(order, actor=actor, reason=reason, user=user)
    if new_status == "confirmed" and order.status == "pending":
        raise ApiError(409, "invalid_transition", "Pending orders are confirmed by a verified payment.")
    if new_status == "completed" and order.fulfilment_status != "delivered":
        raise ApiError(409, "invalid_transition", "Mark the order as delivered to complete it.")
    order.status = new_status
    labels = {"on_hold": "Order placed on hold.", "confirmed": "Order released from hold.",
              "completed": "Order completed."}
    add_event(order, new_status, labels[new_status] + (f" {reason}" if reason else ""), actor=actor,
              public=new_status != "on_hold")


def set_fulfilment(order, new_status, actor, carrier=None, tracking_number=None):
    if order.status != "confirmed":
        raise ApiError(409, "invalid_transition", "Only confirmed orders can be fulfilled.")
    if new_status not in FULFILMENT_ORDER:
        raise ApiError(422, "validation_error", "Unknown fulfilment status.")
    current, target = FULFILMENT_ORDER.index(order.fulfilment_status), FULFILMENT_ORDER.index(new_status)
    if target <= current:
        raise ApiError(409, "invalid_transition", f"The order is already {order.fulfilment_status}.")
    now = utcnow()
    if carrier is not None:
        order.carrier = carrier or None
    if tracking_number is not None:
        order.tracking_number = tracking_number or None
    order.fulfilment_status = new_status
    if new_status == "packed":
        add_event(order, "packed", "Your order has been packed.", actor=actor)
    elif new_status == "shipped":
        order.shipped_at = now
        detail = f" via {order.carrier}" if order.carrier else ""
        tracking = f" Tracking number: {order.tracking_number}." if order.tracking_number else ""
        add_event(order, "shipped", f"Your order is on its way{detail}.{tracking}", actor=actor)
        email.send_order_update(order, f"Good news — your order is on its way{detail}.{tracking}")
    elif new_status == "delivered":
        order.shipped_at = order.shipped_at or now
        order.delivered_at = now
        order.status = "completed"
        add_event(order, "delivered", "Delivered. Enjoy!", actor=actor)
        email.send_order_update(order, "Your order has been delivered. We hope you love it.")


def record_refund(order, actor, amount=None, restock=False, note=None, user=None):
    if order.payment_status not in ("paid", "refund_pending"):
        raise ApiError(409, "invalid_transition", "Only paid orders can be refunded.")
    amount = order.total if amount is None else amount
    if amount <= 0 or amount > order.total:
        raise ApiError(422, "validation_error", "Refund amount must be between 1 and the order total.")
    if restock and order.stock_state == "committed":
        _restore_stock(order, user=user, note="Returned items restocked")
    order.payment_status = "refunded"
    order.refund_amount = amount
    order.refunded_at = utcnow()
    add_event(order, "refunded", f"Refund of {email.naira(amount)} issued." + (f" {note}" if note else ""), actor=actor)
    email.send_order_update(order, f"A refund of {email.naira(amount)} has been issued for your order.")


def find_for_viewer(number, user=None, token=None):
    order = Order.query.filter_by(number=(number or "").upper()).first()
    if not order:
        raise ApiError(404, "not_found", "We could not find that order.")
    owner = user and (order.user_id == user.id or user.role == "admin")
    guest = token and secrets.compare_digest(token, order.access_token)
    if not owner and not guest:
        raise ApiError(404, "not_found", "We could not find that order.")
    return order
