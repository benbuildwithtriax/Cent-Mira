"""Coupon validation and order totals. All amounts are integer kobo."""
from app.models import Coupon, Order
from app.services.settings import get_setting
from app.utils.common import utcnow


def find_coupon(code):
    if not code:
        return None
    return Coupon.query.filter_by(code=code.strip().upper()).first()


def coupon_problem(coupon, subtotal, email=None, user=None):
    """Return a human-readable reason the coupon cannot be used, or None if it is valid."""
    now = utcnow()
    if not coupon or not coupon.is_active:
        return "That code is not valid."
    if coupon.starts_at and coupon.starts_at > now:
        return "That code is not active yet."
    if coupon.ends_at and coupon.ends_at < now:
        return "That code has expired."
    if coupon.usage_limit is not None and coupon.used_count >= coupon.usage_limit:
        return "That code has reached its usage limit."
    if subtotal < coupon.min_subtotal:
        return f"Spend at least ₦{coupon.min_subtotal // 100:,} to use this code."
    if coupon.once_per_customer and (email or user):
        query = Order.query.filter(Order.coupon_id == coupon.id, Order.status != "cancelled")
        if user:
            query = query.filter((Order.user_id == user.id) | (Order.email == user.email))
        else:
            query = query.filter(Order.email == email)
        if query.first():
            return "You have already used this code."
    return None


def discount_for(coupon, subtotal):
    if not coupon:
        return 0
    if coupon.type == "percent":
        amount = subtotal * min(coupon.value, 100) // 100
    elif coupon.type == "fixed":
        amount = coupon.value
    else:
        amount = 0
    if coupon.max_discount:
        amount = min(amount, coupon.max_discount)
    return max(0, min(amount, subtotal))


def shipping_for(method, subtotal_after_discount, coupon=None):
    if not method:
        return 0
    if coupon and coupon.type == "free_shipping":
        return 0
    threshold = get_setting("store").get("free_shipping_threshold") or 0
    if threshold and method.free_shipping_eligible and subtotal_after_discount >= threshold:
        return 0
    return method.price


def totals(subtotal, coupon=None, method=None):
    discount = discount_for(coupon, subtotal)
    shipping = shipping_for(method, subtotal - discount, coupon)
    return {
        "subtotal": subtotal,
        "discount_total": discount,
        "shipping_total": shipping,
        "total": subtotal - discount + shipping,
    }
