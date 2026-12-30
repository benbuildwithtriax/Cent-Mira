from app.extensions import db
from app.utils.common import iso, utcnow

ORDER_STATUSES = ("pending", "confirmed", "on_hold", "completed", "cancelled")
PAYMENT_STATUSES = ("pending", "paid", "failed", "refund_pending", "refunded")
FULFILMENT_STATUSES = ("unfulfilled", "packed", "shipped", "delivered")
# What has happened to the stock behind this order.
STOCK_STATES = ("reserved", "committed", "released", "restored")
PAYMENT_METHODS = ("online", "pay_on_delivery")


class Order(db.Model):
    __tablename__ = "orders"

    id = db.Column(db.Integer, primary_key=True)
    number = db.Column(db.String(20), unique=True, nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), index=True)
    # Lets guests open their order page without an account.
    access_token = db.Column(db.String(64), nullable=False)
    idempotency_key = db.Column(db.String(64), unique=True)

    email = db.Column(db.String(120), nullable=False, index=True)
    phone = db.Column(db.String(20), nullable=False)
    customer_name = db.Column(db.String(80), nullable=False)

    status = db.Column(db.String(20), nullable=False, default="pending", index=True)
    payment_status = db.Column(db.String(20), nullable=False, default="pending", index=True)
    fulfilment_status = db.Column(db.String(20), nullable=False, default="unfulfilled", index=True)
    stock_state = db.Column(db.String(20), nullable=False, default="reserved")
    payment_method = db.Column(db.String(20), nullable=False, default="online")

    currency = db.Column(db.String(3), nullable=False, default="NGN")
    subtotal = db.Column(db.Integer, nullable=False)
    discount_total = db.Column(db.Integer, nullable=False, default=0)
    shipping_total = db.Column(db.Integer, nullable=False, default=0)
    total = db.Column(db.Integer, nullable=False)
    coupon_id = db.Column(db.Integer, db.ForeignKey("coupons.id", ondelete="SET NULL"))
    coupon_code = db.Column(db.String(40))
    coupon_claimed = db.Column(db.Boolean, nullable=False, default=False)

    ship_name = db.Column(db.String(80), nullable=False)
    ship_phone = db.Column(db.String(20), nullable=False)
    ship_line1 = db.Column(db.String(160), nullable=False)
    ship_line2 = db.Column(db.String(160))
    ship_city = db.Column(db.String(80), nullable=False)
    ship_state = db.Column(db.String(40), nullable=False)
    ship_country = db.Column(db.String(2), nullable=False, default="NG")
    shipping_method_id = db.Column(db.Integer, db.ForeignKey("shipping_methods.id", ondelete="SET NULL"))
    shipping_method_name = db.Column(db.String(80), nullable=False)
    shipping_eta = db.Column(db.String(80))
    carrier = db.Column(db.String(80))
    tracking_number = db.Column(db.String(80))

    customer_note = db.Column(db.Text)
    admin_note = db.Column(db.Text)
    cancel_reason = db.Column(db.String(255))
    refund_amount = db.Column(db.Integer, nullable=False, default=0)

    created_at = db.Column(db.DateTime, default=utcnow, nullable=False, index=True)
    reserved_until = db.Column(db.DateTime)
    paid_at = db.Column(db.DateTime)
    shipped_at = db.Column(db.DateTime)
    delivered_at = db.Column(db.DateTime)
    cancelled_at = db.Column(db.DateTime)
    refunded_at = db.Column(db.DateTime)

    user = db.relationship("User", backref=db.backref("orders", lazy="dynamic"))
    items = db.relationship("OrderItem", back_populates="order", cascade="all, delete-orphan", order_by="OrderItem.id")
    events = db.relationship(
        "OrderEvent", back_populates="order", cascade="all, delete-orphan", order_by="OrderEvent.id"
    )
    payments = db.relationship("Payment", back_populates="order", cascade="all, delete-orphan", order_by="Payment.id")

    __table_args__ = (
        db.CheckConstraint("total >= 0", name="total_non_negative"),
        db.CheckConstraint("status IN ('pending','confirmed','on_hold','completed','cancelled')", name="status_valid"),
        db.CheckConstraint(
            "payment_status IN ('pending','paid','failed','refund_pending','refunded')", name="payment_status_valid"
        ),
        db.CheckConstraint(
            "fulfilment_status IN ('unfulfilled','packed','shipped','delivered')", name="fulfilment_status_valid"
        ),
    )

    @property
    def can_cancel(self):
        return self.status in ("pending", "confirmed", "on_hold") and self.fulfilment_status in (
            "unfulfilled",
            "packed",
        )

    @property
    def can_pay(self):
        return (
            self.status == "pending"
            and self.payment_method == "online"
            and self.payment_status in ("pending", "failed")
        )

    def summary_dict(self):
        return {
            "number": self.number,
            "status": self.status,
            "payment_status": self.payment_status,
            "fulfilment_status": self.fulfilment_status,
            "payment_method": self.payment_method,
            "total": self.total,
            "currency": self.currency,
            "item_count": sum(item.quantity for item in self.items),
            "preview_images": [item.image_url for item in self.items[:3] if item.image_url],
            "customer_name": self.customer_name,
            "email": self.email,
            "created_at": iso(self.created_at),
        }

    def to_dict(self, admin=False):
        data = self.summary_dict()
        data.update(
            phone=self.phone,
            subtotal=self.subtotal,
            discount_total=self.discount_total,
            shipping_total=self.shipping_total,
            coupon_code=self.coupon_code,
            items=[item.to_dict() for item in self.items],
            shipping_address={
                "full_name": self.ship_name,
                "phone": self.ship_phone,
                "line1": self.ship_line1,
                "line2": self.ship_line2,
                "city": self.ship_city,
                "state": self.ship_state,
                "country": self.ship_country,
            },
            shipping_method={"name": self.shipping_method_name, "eta": self.shipping_eta},
            carrier=self.carrier,
            tracking_number=self.tracking_number,
            customer_note=self.customer_note,
            cancel_reason=self.cancel_reason,
            refund_amount=self.refund_amount,
            can_cancel=self.can_cancel,
            can_pay=self.can_pay,
            reserved_until=iso(self.reserved_until),
            paid_at=iso(self.paid_at),
            shipped_at=iso(self.shipped_at),
            delivered_at=iso(self.delivered_at),
            cancelled_at=iso(self.cancelled_at),
            refunded_at=iso(self.refunded_at),
            events=[event.to_dict(admin=admin) for event in self.events if admin or event.is_public],
        )
        if admin:
            data.update(
                id=self.id,
                user_id=self.user_id,
                admin_note=self.admin_note,
                stock_state=self.stock_state,
                payments=[payment.to_dict() for payment in self.payments],
            )
        return data


class OrderItem(db.Model):
    """A snapshot of what was bought, so later catalogue edits never rewrite history."""

    __tablename__ = "order_items"

    id = db.Column(db.Integer, primary_key=True)
    order_id = db.Column(db.Integer, db.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    product_id = db.Column(db.Integer, db.ForeignKey("products.id", ondelete="SET NULL"), index=True)
    variant_id = db.Column(db.Integer, db.ForeignKey("product_variants.id", ondelete="SET NULL"), index=True)
    product_name = db.Column(db.String(120), nullable=False)
    product_slug = db.Column(db.String(140))
    sku = db.Column(db.String(64))
    size = db.Column(db.String(20))
    color = db.Column(db.String(40))
    image_url = db.Column(db.String(500))
    unit_price = db.Column(db.Integer, nullable=False)
    quantity = db.Column(db.Integer, nullable=False)
    line_total = db.Column(db.Integer, nullable=False)

    order = db.relationship("Order", back_populates="items")

    __table_args__ = (db.CheckConstraint("quantity > 0", name="quantity_positive"),)

    def to_dict(self):
        return {
            "id": self.id,
            "product_id": self.product_id,
            "variant_id": self.variant_id,
            "product_name": self.product_name,
            "product_slug": self.product_slug,
            "sku": self.sku,
            "size": self.size,
            "color": self.color,
            "image_url": self.image_url,
            "unit_price": self.unit_price,
            "quantity": self.quantity,
            "line_total": self.line_total,
        }


class OrderEvent(db.Model):
    """Append-only order history, shown as the tracking timeline."""

    __tablename__ = "order_events"

    id = db.Column(db.Integer, primary_key=True)
    order_id = db.Column(db.Integer, db.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    type = db.Column(db.String(40), nullable=False)
    message = db.Column(db.String(255), nullable=False)
    actor = db.Column(db.String(80), nullable=False, default="system")
    is_public = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    order = db.relationship("Order", back_populates="events")

    def to_dict(self, admin=False):
        data = {"type": self.type, "message": self.message, "created_at": iso(self.created_at)}
        if admin:
            data.update(actor=self.actor, is_public=self.is_public)
        return data


class Payment(db.Model):
    """One payment attempt. An order can have several; at most one succeeds."""

    __tablename__ = "payments"

    id = db.Column(db.Integer, primary_key=True)
    order_id = db.Column(db.Integer, db.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    provider = db.Column(db.String(20), nullable=False)
    reference = db.Column(db.String(64), unique=True, nullable=False)
    amount = db.Column(db.Integer, nullable=False)
    currency = db.Column(db.String(3), nullable=False, default="NGN")
    status = db.Column(db.String(20), nullable=False, default="initialized", index=True)
    authorization_url = db.Column(db.String(500))
    provider_transaction_id = db.Column(db.String(64))
    channel = db.Column(db.String(40))
    gateway_response = db.Column(db.String(255))
    raw = db.Column(db.JSON)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)
    verified_at = db.Column(db.DateTime)

    order = db.relationship("Order", back_populates="payments")

    __table_args__ = (
        db.CheckConstraint("status IN ('initialized','success','failed','abandoned')", name="status_valid"),
    )

    def to_dict(self):
        return {
            "reference": self.reference,
            "provider": self.provider,
            "amount": self.amount,
            "currency": self.currency,
            "status": self.status,
            "channel": self.channel,
            "gateway_response": self.gateway_response,
            "created_at": iso(self.created_at),
            "verified_at": iso(self.verified_at),
        }
