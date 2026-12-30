"""Shopping bag, delivery options and checkout."""
from flask import request

from app.blueprints.carts import carts_bp
from app.extensions import db, limiter
from app.services import cart as cart_service
from app.services import orders as order_service
from app.services import payments, pricing
from app.services.settings import NIGERIAN_STATES, get_setting
from app.utils.api import ApiError, json_body, ok
from app.utils.auth import current_user
from app.utils.validation import V


def _cart_response(cart, status=200, message=None):
    state = request.args.get("state")
    method_id = request.args.get("shipping_method_id", type=int)
    return ok(cart_service.serialize(cart, state if state in NIGERIAN_STATES else None, method_id),
              status=status, message=message)


@carts_bp.get("/cart")
def view_cart():
    cart = cart_service.get_cart()
    db.session.commit()  # persists a guest-cart merge, if one just happened
    return _cart_response(cart)


@carts_bp.post("/cart/items")
@limiter.limit("120 per minute")
def add_item():
    v = V(json_body())
    variant_id = v.integer("variant_id", required=True, min_value=1)
    quantity = v.integer("quantity", default=1, min_value=1, max_value=cart_service.MAX_QUANTITY)
    v.done()
    cart = cart_service.get_cart(create=True)
    variant = cart_service.add_item(cart, variant_id, quantity)
    db.session.commit()
    return _cart_response(cart, status=201, message=f"{variant.product.name} added to your bag.")


@carts_bp.patch("/cart/items/<int:item_id>")
def update_item(item_id):
    v = V(json_body())
    quantity = v.integer("quantity", required=True, min_value=0, max_value=cart_service.MAX_QUANTITY)
    v.done()
    cart = cart_service.get_cart()
    if not cart:
        raise ApiError(404, "not_found", "That item is not in your bag.")
    cart_service.set_quantity(cart, item_id, quantity)
    db.session.commit()
    return _cart_response(cart)


@carts_bp.delete("/cart/items/<int:item_id>")
def remove_item(item_id):
    cart = cart_service.get_cart()
    if not cart:
        raise ApiError(404, "not_found", "That item is not in your bag.")
    cart_service.remove_item(cart, item_id)
    db.session.commit()
    return _cart_response(cart)


@carts_bp.post("/cart/coupon")
@limiter.limit("20 per minute")
def apply_coupon():
    v = V(json_body())
    code = v.string("code", required=True, max_len=40)
    v.done()
    cart = cart_service.get_cart()
    if not cart or not cart.items:
        raise ApiError(409, "cart_empty", "Add something to your bag before applying a code.")
    coupon = pricing.find_coupon(code)
    subtotal = sum(item.variant.price * item.quantity for item in cart.items)
    problem = pricing.coupon_problem(coupon, subtotal, user=current_user())
    if problem:
        raise ApiError(422, "coupon_invalid", problem, fields={"code": problem})
    cart.coupon_code = coupon.code
    db.session.commit()
    return _cart_response(cart, message=f"Code {coupon.code} applied.")


@carts_bp.delete("/cart/coupon")
def remove_coupon():
    cart = cart_service.get_cart()
    if cart:
        cart.coupon_code = None
        db.session.commit()
    return _cart_response(cart)


@carts_bp.get("/shipping-methods")
def shipping_methods():
    state = request.args.get("state")
    if state and state not in NIGERIAN_STATES:
        raise ApiError(400, "validation_error", "Unknown state.")
    store = get_setting("store")
    pod_states = store.get("pay_on_delivery_states") or []
    return ok({
        "methods": [m.to_dict() for m in cart_service.available_shipping_methods(state)],
        "pay_on_delivery": bool(store.get("pay_on_delivery_enabled")) and (not pod_states or state in pod_states),
    })


@carts_bp.post("/checkout")
@limiter.limit("20 per hour")
def checkout():
    """Create the order, reserve stock, and (for online payment) open a gateway session."""
    order_service.expire_stale_orders()
    user = current_user()
    cart = cart_service.get_cart()
    order, created = order_service.place_order(cart, user, json_body())

    payment_data = None
    if order.can_pay:
        payment = payments.start_payment(order)
        payment_data = {"reference": payment.reference, "authorization_url": payment.authorization_url,
                        "provider": payment.provider}
    return ok({"order": order.to_dict(), "order_token": order.access_token, "payment": payment_data},
              status=201 if created else 200)
