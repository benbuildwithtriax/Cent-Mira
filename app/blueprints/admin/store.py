"""Coupons, delivery options, reviews, storefront content and newsletter subscribers."""
from datetime import datetime

from flask import request

from app.blueprints.admin import admin_bp
from app.blueprints.admin.operations import _csv_response
from app.extensions import db
from app.models import Coupon, NewsletterSubscriber, Review, ShippingMethod
from app.models.store import COUPON_TYPES
from app.services.settings import DEFAULTS, NIGERIAN_STATES, all_settings, set_setting
from app.utils.api import ApiError, json_body, ok, paginate
from app.utils.common import iso
from app.utils.validation import V


def _date(v, key):
    raw = v.string(key, max_len=30)
    if not raw:
        v.clean[key] = None
        return None
    try:
        value = datetime.fromisoformat(raw.replace("Z", "")).replace(tzinfo=None)
    except ValueError:
        v.fail(key, "Enter a valid date.")
        return None
    v.clean[key] = value
    return value


# ---------------------------------------------------------------- coupons
def _coupon_fields(data, coupon_id=None):
    v = V(data)
    code = v.string("code", required=True, max_len=40, min_len=3)
    v.string("description", max_len=200, default=None)
    kind = v.string("type", required=True, choices=COUPON_TYPES)
    value = v.integer("value", min_value=0, max_value=10**10, default=0)
    v.integer("min_subtotal", min_value=0, max_value=10**10, default=0)
    v.integer("max_discount", min_value=1, max_value=10**10, default=None)
    v.integer("usage_limit", min_value=1, max_value=10**7, default=None)
    v.boolean("once_per_customer", default=False)
    v.boolean("is_active", default=True)
    start, end = _date(v, "starts_at"), _date(v, "ends_at")
    if kind == "percent" and not 1 <= (value or 0) <= 100:
        v.fail("value", "Percentage must be between 1 and 100.")
    if kind == "fixed" and not value:
        v.fail("value", "Enter the discount amount.")
    if start and end and end <= start:
        v.fail("ends_at", "End date must be after the start date.")
    if code:
        code = "".join(ch for ch in code.upper() if ch.isalnum() or ch in "-_")
        v.clean["code"] = code
        clash = Coupon.query.filter(Coupon.code == code)
        if coupon_id:
            clash = clash.filter(Coupon.id != coupon_id)
        if clash.first():
            v.fail("code", "That code already exists.")
    return v.done()


@admin_bp.get("/coupons")
def admin_coupons():
    return ok([c.to_dict() for c in Coupon.query.order_by(Coupon.created_at.desc(), Coupon.id.desc())])


@admin_bp.post("/coupons")
def create_coupon():
    coupon = Coupon(**_coupon_fields(json_body()))
    db.session.add(coupon)
    db.session.commit()
    return ok(coupon.to_dict(), status=201, message="Coupon created.")


def _find(model, item_id, label):
    item = db.session.get(model, item_id)
    if not item:
        raise ApiError(404, "not_found", f"We could not find that {label}.")
    return item


@admin_bp.put("/coupons/<int:coupon_id>")
def update_coupon(coupon_id):
    coupon = _find(Coupon, coupon_id, "coupon")
    for key, value in _coupon_fields(json_body(), coupon_id).items():
        setattr(coupon, key, value)
    db.session.commit()
    return ok(coupon.to_dict(), message="Coupon saved.")


@admin_bp.delete("/coupons/<int:coupon_id>")
def delete_coupon(coupon_id):
    db.session.delete(_find(Coupon, coupon_id, "coupon"))
    db.session.commit()
    return ok(None, message="Coupon deleted.")


# ---------------------------------------------------------------- delivery options
def _shipping_fields(data):
    v = V(data)
    v.string("name", required=True, max_len=80, min_len=2)
    v.string("description", max_len=200, default=None)
    v.string("eta", max_len=80, default=None)
    v.integer("price", required=True, min_value=0, max_value=10**9)
    states = v.list_of("states", str, default=[], max_items=40)
    v.boolean("free_shipping_eligible", default=True)
    v.boolean("is_pickup", default=False)
    v.boolean("is_active", default=True)
    v.integer("position", min_value=0, max_value=999, default=0)
    if states and any(state not in NIGERIAN_STATES for state in states):
        v.fail("states", "Unknown state in list.")
    return v.done()


@admin_bp.get("/shipping-methods")
def admin_shipping_methods():
    return ok([m.to_dict() for m in ShippingMethod.query.order_by(ShippingMethod.position, ShippingMethod.id)])


@admin_bp.post("/shipping-methods")
def create_shipping_method():
    method = ShippingMethod(**_shipping_fields(json_body()))
    db.session.add(method)
    db.session.commit()
    return ok(method.to_dict(), status=201, message="Delivery option created.")


@admin_bp.put("/shipping-methods/<int:method_id>")
def update_shipping_method(method_id):
    method = _find(ShippingMethod, method_id, "delivery option")
    for key, value in _shipping_fields(json_body()).items():
        setattr(method, key, value)
    db.session.commit()
    return ok(method.to_dict(), message="Delivery option saved.")


@admin_bp.delete("/shipping-methods/<int:method_id>")
def delete_shipping_method(method_id):
    db.session.delete(_find(ShippingMethod, method_id, "delivery option"))
    db.session.commit()
    return ok(None, message="Delivery option deleted.")


# ---------------------------------------------------------------- reviews
@admin_bp.get("/reviews")
def admin_reviews():
    query = Review.query
    if request.args.get("status") in ("pending", "approved", "rejected"):
        query = query.filter_by(status=request.args["status"])
    items, meta = paginate(query.order_by(Review.created_at.desc()), lambda r: r.to_dict(admin=True), 20, 100)
    meta["pending"] = Review.query.filter_by(status="pending").count()
    return ok(items, meta=meta)


@admin_bp.patch("/reviews/<int:review_id>")
def moderate_review(review_id):
    review = _find(Review, review_id, "review")
    v = V(json_body())
    status = v.string("status", required=True, choices=["pending", "approved", "rejected"])
    v.done()
    review.status = status
    db.session.commit()
    return ok(review.to_dict(admin=True), message=f"Review {status}.")


@admin_bp.delete("/reviews/<int:review_id>")
def delete_review(review_id):
    db.session.delete(_find(Review, review_id, "review"))
    db.session.commit()
    return ok(None, message="Review deleted.")


# ---------------------------------------------------------------- storefront content & store settings
def _text(value, limit):
    return str(value or "").strip()[:limit]


def _clean_setting(key, data):
    """Whitelist and bound every editable field so settings can never hold arbitrary data."""
    if key == "store":
        v = V(data)
        v.string("name", required=True, max_len=60)
        v.email("support_email")
        v.string("support_phone", max_len=30, default="")
        v.string("instagram", max_len=200, default="")
        v.integer("free_shipping_threshold", min_value=0, max_value=10**10, default=0)
        v.boolean("pay_on_delivery_enabled", default=False)
        states = v.list_of("pay_on_delivery_states", str, default=[], max_items=40)
        if states and any(state not in NIGERIAN_STATES for state in states):
            v.fail("pay_on_delivery_states", "Unknown state in list.")
        return v.done()
    if key == "announcement":
        v = V(data)
        v.boolean("enabled", default=True)
        messages = v.list_of("messages", str, default=[], max_items=6)
        clean = v.done()
        clean["messages"] = [m.strip()[:120] for m in messages or [] if m.strip()]
        return clean
    limits = {"eyebrow": 80, "headline": 120, "subheadline": 300, "body": 1200, "cta_label": 40, "cta_href": 200,
              "secondary_label": 40, "secondary_href": 200, "image_url": 500, "image_alt": 200, "coupon_code": 40}
    clean = {field: _text(data.get(field), limits[field]) for field in DEFAULTS[key] if field in limits}
    for field in ("cta_href", "secondary_href"):
        if clean.get(field) and not clean[field].startswith("/"):
            raise ApiError(422, "validation_error", "Links must be internal paths starting with /.",
                           fields={field: "Must start with /."})
    if clean.get("image_url") and not clean["image_url"].startswith(("/media/", "https://")):
        raise ApiError(422, "validation_error", "Images must be uploaded or use an https:// address.",
                       fields={"image_url": "Upload an image or use an https:// address."})
    if "enabled" in DEFAULTS[key]:
        clean["enabled"] = bool(data.get("enabled"))
    if "points" in DEFAULTS[key]:
        clean["points"] = [
            {"title": _text(p.get("title"), 60), "text": _text(p.get("text"), 240)}
            for p in (data.get("points") or [])[:4] if isinstance(p, dict) and _text(p.get("title"), 60)
        ]
    return clean


@admin_bp.get("/settings")
def admin_settings():
    return ok(all_settings())


@admin_bp.put("/settings/<key>")
def update_setting(key):
    if key not in DEFAULTS:
        raise ApiError(404, "not_found", "Unknown settings section.")
    set_setting(key, _clean_setting(key, json_body()))
    db.session.commit()
    return ok(all_settings()[key], message="Saved.")


# ---------------------------------------------------------------- newsletter
@admin_bp.get("/subscribers")
def admin_subscribers():
    query = NewsletterSubscriber.query.order_by(NewsletterSubscriber.created_at.desc())
    items, meta = paginate(query, lambda s: s.to_dict(), 30, 200)
    return ok(items, meta=meta)


@admin_bp.get("/subscribers/export.csv")
def export_subscribers():
    rows = [[s.email, s.source, iso(s.created_at)] for s in NewsletterSubscriber.query.order_by(
        NewsletterSubscriber.created_at.desc()).limit(50000)]
    return _csv_response("cent-mira-subscribers.csv", ["Email", "Source", "Subscribed"], rows)
