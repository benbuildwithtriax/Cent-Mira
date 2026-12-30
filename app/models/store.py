"""Coupons, shipping, inventory ledger, site content and newsletter."""
from app.extensions import db
from app.utils.common import iso, utcnow

COUPON_TYPES = ("percent", "fixed", "free_shipping")
INVENTORY_TYPES = ("initial", "adjustment", "reserve", "release", "sale", "restock")


class Coupon(db.Model):
    __tablename__ = "coupons"

    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(40), unique=True, nullable=False)
    description = db.Column(db.String(200))
    type = db.Column(db.String(20), nullable=False)
    value = db.Column(db.Integer, nullable=False, default=0)  # percent (1-100) or kobo
    min_subtotal = db.Column(db.Integer, nullable=False, default=0)
    max_discount = db.Column(db.Integer)
    usage_limit = db.Column(db.Integer)
    used_count = db.Column(db.Integer, nullable=False, default=0)
    once_per_customer = db.Column(db.Boolean, nullable=False, default=False)
    starts_at = db.Column(db.DateTime)
    ends_at = db.Column(db.DateTime)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    __table_args__ = (
        db.CheckConstraint("type IN ('percent','fixed','free_shipping')", name="type_valid"),
        db.CheckConstraint("value >= 0", name="value_non_negative"),
        db.CheckConstraint("used_count >= 0", name="used_non_negative"),
    )

    def to_dict(self):
        return {
            "id": self.id,
            "code": self.code,
            "description": self.description,
            "type": self.type,
            "value": self.value,
            "min_subtotal": self.min_subtotal,
            "max_discount": self.max_discount,
            "usage_limit": self.usage_limit,
            "used_count": self.used_count,
            "once_per_customer": self.once_per_customer,
            "starts_at": iso(self.starts_at),
            "ends_at": iso(self.ends_at),
            "is_active": self.is_active,
        }


class ShippingMethod(db.Model):
    __tablename__ = "shipping_methods"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(80), nullable=False)
    description = db.Column(db.String(200))
    eta = db.Column(db.String(80))
    price = db.Column(db.Integer, nullable=False, default=0)
    # List of state names this method serves; NULL/empty means nationwide.
    states = db.Column(db.JSON)
    free_shipping_eligible = db.Column(db.Boolean, nullable=False, default=True)
    is_pickup = db.Column(db.Boolean, nullable=False, default=False)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    position = db.Column(db.Integer, nullable=False, default=0)

    __table_args__ = (db.CheckConstraint("price >= 0", name="price_non_negative"),)

    def serves(self, state):
        return not self.states or state in self.states

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "eta": self.eta,
            "price": self.price,
            "states": self.states or [],
            "free_shipping_eligible": self.free_shipping_eligible,
            "is_pickup": self.is_pickup,
            "is_active": self.is_active,
            "position": self.position,
        }


class InventoryTransaction(db.Model):
    """Append-only ledger: every stock movement, who caused it and the resulting levels."""

    __tablename__ = "inventory_transactions"

    id = db.Column(db.Integer, primary_key=True)
    variant_id = db.Column(
        db.Integer, db.ForeignKey("product_variants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    type = db.Column(db.String(20), nullable=False, index=True)
    on_hand_delta = db.Column(db.Integer, nullable=False, default=0)
    reserved_delta = db.Column(db.Integer, nullable=False, default=0)
    on_hand_after = db.Column(db.Integer, nullable=False)
    reserved_after = db.Column(db.Integer, nullable=False)
    order_id = db.Column(db.Integer, db.ForeignKey("orders.id", ondelete="SET NULL"), index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"))
    note = db.Column(db.String(255))
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False, index=True)

    variant = db.relationship("ProductVariant")
    order = db.relationship("Order")
    user = db.relationship("User")

    def to_dict(self):
        return {
            "id": self.id,
            "type": self.type,
            "on_hand_delta": self.on_hand_delta,
            "reserved_delta": self.reserved_delta,
            "on_hand_after": self.on_hand_after,
            "reserved_after": self.reserved_after,
            "order_number": self.order.number if self.order else None,
            "actor": self.user.name if self.user else "System",
            "note": self.note,
            "created_at": iso(self.created_at),
            "variant": {
                "id": self.variant.id,
                "sku": self.variant.sku,
                "label": self.variant.label,
                "product_name": self.variant.product.name,
            },
        }


class SiteSetting(db.Model):
    """Editable storefront content and store configuration, stored as JSON documents."""

    __tablename__ = "site_settings"

    key = db.Column(db.String(60), primary_key=True)
    value = db.Column(db.JSON, nullable=False)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow, nullable=False)


class NewsletterSubscriber(db.Model):
    __tablename__ = "newsletter_subscribers"

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(120), unique=True, nullable=False)
    source = db.Column(db.String(40), nullable=False, default="footer")
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    def to_dict(self):
        return {"id": self.id, "email": self.email, "source": self.source, "created_at": iso(self.created_at)}
