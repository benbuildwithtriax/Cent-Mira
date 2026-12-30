"""Shopping bag logic shared by guests (cookie token) and signed-in customers."""
from flask import current_app, g, request
from sqlalchemy.orm import selectinload

from app.extensions import db
from app.models import Cart, CartItem, Product, ProductVariant, ShippingMethod
from app.services import pricing
from app.services.settings import get_setting
from app.utils.api import ApiError
from app.utils.auth import current_user
from app.utils.common import random_token

MAX_QUANTITY = 20


def _cookie_cart():
    token = request.cookies.get(current_app.config["CART_COOKIE_NAME"])
    if not token or len(token) > 64:
        return None
    return Cart.query.filter_by(token=token, user_id=None).first()


def get_cart(create=False):
    """Resolve the current visitor's cart. Guest carts are adopted on first authenticated use."""
    user = current_user()
    guest = _cookie_cart()
    cart = Cart.query.filter_by(user_id=user.id).first() if user else guest
    if user and guest and guest.items:
        cart = merge_guest_cart(user, guest)
    if not cart and create:
        cart = Cart(token=random_token(24), user_id=user.id if user else None)
        db.session.add(cart)
        db.session.flush()
    if cart and not user:
        g.cart_cookie = cart.token  # (re)issued by the after_request hook
    return cart


def merge_guest_cart(user, guest):
    cart = Cart.query.filter_by(user_id=user.id).first()
    if not cart:
        guest.user_id = user.id
        db.session.flush()
        return guest
    existing = {item.variant_id: item for item in cart.items}
    for item in list(guest.items):
        if item.variant_id in existing:
            target = existing[item.variant_id]
            target.quantity = min(MAX_QUANTITY, target.quantity + item.quantity)
        else:
            cart.items.append(CartItem(variant_id=item.variant_id, quantity=item.quantity))
    if guest.coupon_code and not cart.coupon_code:
        cart.coupon_code = guest.coupon_code
    db.session.delete(guest)
    db.session.flush()
    return cart


def _sellable_variant(variant_id):
    variant = db.session.get(ProductVariant, variant_id)
    if not variant or not variant.is_active or variant.product.status != "active":
        raise ApiError(404, "variant_unavailable", "That item is no longer available.")
    return variant


def add_item(cart, variant_id, quantity):
    variant = _sellable_variant(variant_id)
    item = next((i for i in cart.items if i.variant_id == variant.id), None)
    wanted = (item.quantity if item else 0) + quantity
    _check_quantity(variant, wanted)
    if item:
        item.quantity = wanted
    else:
        cart.items.append(CartItem(variant_id=variant.id, quantity=quantity))
    return variant


def set_quantity(cart, item_id, quantity):
    item = next((i for i in cart.items if i.id == item_id), None)
    if not item:
        raise ApiError(404, "not_found", "That item is not in your bag.")
    if quantity <= 0:
        cart.items.remove(item)
        return
    _check_quantity(item.variant, quantity)
    item.quantity = quantity


def _check_quantity(variant, wanted):
    if wanted > MAX_QUANTITY:
        raise ApiError(409, "quantity_limit", f"You can buy up to {MAX_QUANTITY} of one item per order.")
    if variant.available <= 0:
        raise ApiError(409, "out_of_stock", f"{variant.product.name} ({variant.label}) is sold out.")
    if wanted > variant.available:
        raise ApiError(
            409,
            "insufficient_stock",
            f"Only {variant.available} left of {variant.product.name} ({variant.label}).",
            extra={"available": variant.available},
        )


def remove_item(cart, item_id):
    set_quantity(cart, item_id, 0)


def line_dict(item):
    variant = item.variant
    product = variant.product
    image = next((img for img in product.images if img.color == variant.color), None) or (
        product.images[0] if product.images else None
    )
    sellable = variant.is_active and product.status == "active"
    available = variant.available if sellable else 0
    issue = None
    if available <= 0:
        issue = "Sold out — remove this item to continue."
    elif item.quantity > available:
        issue = f"Only {available} left — reduce the quantity to continue."
    return {
        "id": item.id,
        "variant_id": variant.id,
        "product_id": product.id,
        "name": product.name,
        "slug": product.slug,
        "size": variant.size,
        "color": variant.color,
        "color_hex": variant.color_hex,
        "sku": variant.sku,
        "image": image.to_dict() if image else None,
        "unit_price": variant.price,
        "compare_at_price": product.compare_at_price if product.on_sale and variant.price_override is None else None,
        "quantity": item.quantity,
        "line_total": variant.price * item.quantity,
        "available": available,
        "issue": issue,
    }


def serialize(cart, state=None, shipping_method_id=None):
    """Full priced view of the bag. With no shipping choice yet, shipping is an estimate."""
    store = get_setting("store")
    threshold = store.get("free_shipping_threshold") or 0
    empty = {
        "items": [], "item_count": 0, "subtotal": 0, "discount_total": 0, "shipping_total": None,
        "total": 0, "coupon": None, "coupon_error": None, "has_issues": False,
        "free_shipping_threshold": threshold, "free_shipping_remaining": threshold, "currency": "NGN",
    }
    if not cart:
        return empty
    items = (
        CartItem.query.filter_by(cart_id=cart.id)
        .options(
            selectinload(CartItem.variant).selectinload(ProductVariant.product).selectinload(Product.images)
        )
        .order_by(CartItem.id)
        .all()
    )
    lines = [line_dict(item) for item in items]
    subtotal = sum(line["line_total"] for line in lines)

    coupon, coupon_error = None, None
    if cart.coupon_code:
        coupon = pricing.find_coupon(cart.coupon_code)
        user = current_user()
        coupon_error = pricing.coupon_problem(coupon, subtotal, user=user) if lines else None
        if coupon_error:
            coupon = None

    method = None
    if shipping_method_id:
        method = db.session.get(ShippingMethod, shipping_method_id)
        if method and (not method.is_active or (state and not method.serves(state))):
            method = None
    sums = pricing.totals(subtotal, coupon, method)
    after_discount = subtotal - sums["discount_total"]
    return {
        "items": lines,
        "item_count": sum(line["quantity"] for line in lines),
        "subtotal": subtotal,
        "discount_total": sums["discount_total"],
        "shipping_total": sums["shipping_total"] if method else None,
        "total": sums["total"],
        "coupon": {
            "code": coupon.code,
            "type": coupon.type,
            "description": coupon.description,
        } if coupon else None,
        "coupon_code": cart.coupon_code,
        "coupon_error": coupon_error,
        "has_issues": any(line["issue"] for line in lines),
        "free_shipping_threshold": threshold,
        "free_shipping_remaining": max(0, threshold - after_discount) if threshold else 0,
        "currency": "NGN",
    }


def available_shipping_methods(state=None):
    methods = ShippingMethod.query.filter_by(is_active=True).order_by(ShippingMethod.position, ShippingMethod.id)
    return [m for m in methods if not state or m.serves(state)]
