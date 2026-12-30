"""Signed-in customer area: profile, addresses, orders, wishlist and preferences."""
from sqlalchemy import func
from sqlalchemy.orm import selectinload

from app.blueprints.account import account_bp
from app.blueprints.products.routes import CARD_LOAD
from app.extensions import db
from app.models import Address, Order, Product, User, WishlistItem
from app.services.settings import NIGERIAN_STATES
from app.utils.api import ApiError, json_body, ok, paginate
from app.utils.auth import current_user, login_required
from app.utils.validation import V

MAX_ADDRESSES = 10


@account_bp.get("/account/overview")
@login_required
def overview():
    user = current_user()
    orders = Order.query.filter_by(user_id=user.id)
    spent = db.session.query(func.coalesce(func.sum(Order.total), 0)).filter(
        Order.user_id == user.id, Order.payment_status == "paid").scalar()
    recent = orders.options(selectinload(Order.items)).order_by(Order.created_at.desc()).limit(3).all()
    default = next((a for a in user.addresses if a.is_default), user.addresses[0] if user.addresses else None)
    return ok({
        "order_count": orders.count(),
        "open_order_count": orders.filter(Order.status.in_(["pending", "confirmed", "on_hold"])).count(),
        "total_spent": spent,
        "wishlist_count": WishlistItem.query.filter_by(user_id=user.id).count(),
        "recent_orders": [o.summary_dict() for o in recent],
        "default_address": default.to_dict() if default else None,
    })


@account_bp.patch("/account/profile")
@login_required
def update_profile():
    user = current_user()
    v = V(json_body())
    v.string("name", required=True, max_len=80, min_len=2)
    v.phone("phone")
    clean = v.done()
    user.name = clean["name"]
    user.phone = clean.get("phone")
    db.session.commit()
    return ok({"user": user.to_dict()}, message="Profile updated.")


@account_bp.put("/account/preferences")
@login_required
def update_preferences():
    """Saved shopping preferences, used to pre-select sizes and tailor emails."""
    user = current_user()
    v = V(json_body())
    v.string("top_size", max_len=10)
    v.string("bottom_size", max_len=10)
    v.list_of("favourite_categories", str, default=[], max_items=20)
    v.boolean("newsletter", default=False)
    v.boolean("order_updates", default=True)
    clean = v.done()
    clean["favourite_categories"] = [c[:100] for c in clean["favourite_categories"]]
    user.preferences = clean
    db.session.commit()
    return ok({"user": user.to_dict()}, message="Preferences saved.")


# ---------------------------------------------------------------- addresses
def _address_fields(data):
    v = V(data)
    v.string("label", max_len=40, default="Home")
    v.string("full_name", required=True, max_len=80, min_len=2)
    v.phone("phone", required=True)
    v.string("line1", required=True, max_len=160, min_len=3)
    v.string("line2", max_len=160, default=None)
    v.string("city", required=True, max_len=80)
    v.string("state", required=True, choices=NIGERIAN_STATES)
    v.boolean("is_default", default=False)
    return v.done()


def _own_address(address_id):
    address = Address.query.filter_by(id=address_id, user_id=current_user().id).first()
    if not address:
        raise ApiError(404, "not_found", "We could not find that address.")
    return address


def _make_default(user, address):
    for other in user.addresses:
        other.is_default = other is address


@account_bp.get("/account/addresses")
@login_required
def list_addresses():
    return ok([a.to_dict() for a in current_user().addresses])


@account_bp.post("/account/addresses")
@login_required
def create_address():
    user = current_user()
    if len(user.addresses) >= MAX_ADDRESSES:
        raise ApiError(409, "limit_reached", f"You can save up to {MAX_ADDRESSES} addresses.")
    clean = _address_fields(json_body())
    make_default = clean.pop("is_default") or not user.addresses
    address = Address(**clean)
    user.addresses.append(address)
    if make_default:
        _make_default(user, address)
    db.session.commit()
    return ok(address.to_dict(), status=201, message="Address saved.")


@account_bp.put("/account/addresses/<int:address_id>")
@login_required
def update_address(address_id):
    address = _own_address(address_id)
    clean = _address_fields(json_body())
    make_default = clean.pop("is_default")
    for key, value in clean.items():
        setattr(address, key, value)
    if make_default:
        _make_default(current_user(), address)
    db.session.commit()
    return ok(address.to_dict(), message="Address updated.")


@account_bp.delete("/account/addresses/<int:address_id>")
@login_required
def delete_address(address_id):
    user = current_user()
    address = _own_address(address_id)
    was_default = address.is_default
    user.addresses.remove(address)
    if was_default and user.addresses:
        user.addresses[0].is_default = True
    db.session.commit()
    return ok(None, message="Address removed.")


# ---------------------------------------------------------------- orders
@account_bp.get("/account/orders")
@login_required
def list_orders():
    query = (
        Order.query.filter_by(user_id=current_user().id)
        .options(selectinload(Order.items)).order_by(Order.created_at.desc())
    )
    items, meta = paginate(query, lambda o: o.summary_dict(), default_per_page=10, max_per_page=50)
    return ok(items, meta=meta)


# ---------------------------------------------------------------- wishlist
@account_bp.get("/account/wishlist")
@login_required
def wishlist():
    rows = (
        WishlistItem.query.filter_by(user_id=current_user().id)
        .join(Product).filter(Product.status == "active")
        .options(selectinload(WishlistItem.product).options(*CARD_LOAD))
        .order_by(WishlistItem.created_at.desc()).all()
    )
    return ok([row.product.card_dict() for row in rows])


@account_bp.get("/account/wishlist/ids")
@login_required
def wishlist_ids():
    rows = WishlistItem.query.filter_by(user_id=current_user().id).with_entities(WishlistItem.product_id).all()
    return ok([row.product_id for row in rows])


@account_bp.put("/account/wishlist/<int:product_id>")
@login_required
def add_to_wishlist(product_id):
    user = current_user()
    product = Product.query.filter_by(id=product_id, status="active").first()
    if not product:
        raise ApiError(404, "not_found", "We could not find that product.")
    if not WishlistItem.query.filter_by(user_id=user.id, product_id=product.id).first():
        db.session.add(WishlistItem(user_id=user.id, product_id=product.id))
        db.session.commit()
    return ok({"product_id": product.id, "in_wishlist": True}, message="Saved to your wishlist.")


@account_bp.delete("/account/wishlist/<int:product_id>")
@login_required
def remove_from_wishlist(product_id):
    WishlistItem.query.filter_by(user_id=current_user().id, product_id=product_id).delete()
    db.session.commit()
    return ok({"product_id": product_id, "in_wishlist": False}, message="Removed from your wishlist.")
