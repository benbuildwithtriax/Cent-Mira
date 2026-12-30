"""Customer-facing order pages: confirmation, tracking, payment retry and cancellation."""
from flask import request

from app.blueprints.orders import orders_bp
from app.extensions import db, limiter
from app.models import Order
from app.services import orders as order_service
from app.services import payments
from app.utils.api import ApiError, json_body, ok
from app.utils.auth import current_user
from app.utils.validation import V


def _order(number):
    token = request.args.get("token") or (request.get_json(silent=True) or {}).get("token")
    return order_service.find_for_viewer(number, current_user(), token)


@orders_bp.get("/orders/<number>")
@limiter.limit("120 per minute")
def order_detail(number):
    order_service.expire_stale_orders()
    return ok(_order(number).to_dict())


@orders_bp.post("/orders/track")
@limiter.limit("20 per hour")
def track_order():
    """Guests look an order up with its number and the email used at checkout."""
    v = V(json_body())
    number = v.string("number", required=True, max_len=20)
    address = v.email("email")
    v.done()
    order = Order.query.filter_by(number=number.upper()).first()
    if not order or order.email != address:
        raise ApiError(404, "not_found", "We could not find an order with that number and email.")
    return ok({"number": order.number, "token": order.access_token})


@orders_bp.post("/orders/<number>/pay")
@limiter.limit("20 per hour")
def pay_order(number):
    order_service.expire_stale_orders()
    order = _order(number)
    payment = payments.start_payment(order)
    return ok({"reference": payment.reference, "authorization_url": payment.authorization_url,
               "provider": payment.provider})


@orders_bp.post("/orders/<number>/cancel")
@limiter.limit("20 per hour")
def cancel_order(number):
    order = _order(number)
    if order.fulfilment_status != "unfulfilled":
        raise ApiError(409, "invalid_transition", "This order is already being prepared. Please contact support.")
    order_service.cancel_order(order, actor="customer", reason="Cancelled by customer.")
    db.session.commit()
    return ok(order.to_dict(), message="Your order has been cancelled.")
