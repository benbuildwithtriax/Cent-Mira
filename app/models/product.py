from app.extensions import db
from app.utils.common import iso, utcnow

PRODUCT_STATUSES = ("draft", "active", "archived")
SIZE_GUIDES = ("tops", "bottoms", "dresses", "outerwear", "accessories", "none")

product_collections = db.Table(
    "product_collections",
    db.Column("product_id", db.Integer, db.ForeignKey("products.id", ondelete="CASCADE"), primary_key=True),
    db.Column("collection_id", db.Integer, db.ForeignKey("collections.id", ondelete="CASCADE"), primary_key=True),
)


class Category(db.Model):
    __tablename__ = "categories"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(80), nullable=False)
    slug = db.Column(db.String(100), unique=True, nullable=False)
    description = db.Column(db.Text)
    image_url = db.Column(db.String(500))
    position = db.Column(db.Integer, nullable=False, default=0)
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    products = db.relationship("Product", back_populates="category")

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "slug": self.slug,
            "description": self.description,
            "image_url": self.image_url,
            "position": self.position,
            "is_active": self.is_active,
        }


class Collection(db.Model):
    __tablename__ = "collections"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(80), nullable=False)
    slug = db.Column(db.String(100), unique=True, nullable=False)
    tagline = db.Column(db.String(160))
    description = db.Column(db.Text)
    image_url = db.Column(db.String(500))
    is_featured = db.Column(db.Boolean, nullable=False, default=False)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    position = db.Column(db.Integer, nullable=False, default=0)

    products = db.relationship("Product", secondary=product_collections, back_populates="collections")

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "slug": self.slug,
            "tagline": self.tagline,
            "description": self.description,
            "image_url": self.image_url,
            "is_featured": self.is_featured,
            "is_active": self.is_active,
            "position": self.position,
        }


class ProductImage(db.Model):
    __tablename__ = "product_images"

    id = db.Column(db.Integer, primary_key=True)
    product_id = db.Column(db.Integer, db.ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    url = db.Column(db.String(500), nullable=False)
    # Responsive renditions: {"480": url, "960": url, "1600": url}
    sizes = db.Column(db.JSON, nullable=False, default=dict)
    alt = db.Column(db.String(200))
    # When set, the image belongs to one colourway and is shown first when it is selected.
    color = db.Column(db.String(40))
    position = db.Column(db.Integer, nullable=False, default=0)

    product = db.relationship("Product", back_populates="images")

    def to_dict(self):
        return {
            "id": self.id,
            "url": self.url,
            "sizes": self.sizes or {},
            "alt": self.alt,
            "color": self.color,
            "position": self.position,
        }


class ProductVariant(db.Model):
    """One sellable size/colour combination. Stock lives here, never on the product."""

    __tablename__ = "product_variants"

    id = db.Column(db.Integer, primary_key=True)
    product_id = db.Column(db.Integer, db.ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    sku = db.Column(db.String(64), unique=True, nullable=False)
    size = db.Column(db.String(20), nullable=False, index=True)
    color = db.Column(db.String(40), nullable=False, index=True)
    color_hex = db.Column(db.String(7), nullable=False, default="#8A8577")
    price_override = db.Column(db.Integer)  # kobo; NULL means "use the product price"
    stock_on_hand = db.Column(db.Integer, nullable=False, default=0)
    stock_reserved = db.Column(db.Integer, nullable=False, default=0)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    position = db.Column(db.Integer, nullable=False, default=0)

    product = db.relationship("Product", back_populates="variants")

    __table_args__ = (
        db.UniqueConstraint("product_id", "size", "color", name="uq_product_variants_option"),
        db.CheckConstraint("stock_on_hand >= 0", name="on_hand_non_negative"),
        db.CheckConstraint("stock_reserved >= 0", name="reserved_non_negative"),
        db.CheckConstraint("stock_reserved <= stock_on_hand", name="reserved_within_on_hand"),
        db.CheckConstraint("price_override IS NULL OR price_override >= 0", name="price_override_non_negative"),
    )

    @property
    def available(self):
        return max(0, self.stock_on_hand - self.stock_reserved)

    @property
    def price(self):
        return self.price_override if self.price_override is not None else self.product.price

    @property
    def label(self):
        return f"{self.color} / {self.size}"

    def to_dict(self, admin=False):
        data = {
            "id": self.id,
            "sku": self.sku,
            "size": self.size,
            "color": self.color,
            "color_hex": self.color_hex,
            "price": self.price,
            "available": self.available if self.is_active else 0,
            "position": self.position,
        }
        if admin:
            data.update(
                price_override=self.price_override,
                stock_on_hand=self.stock_on_hand,
                stock_reserved=self.stock_reserved,
                is_active=self.is_active,
            )
        return data


class Product(db.Model):
    __tablename__ = "products"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    slug = db.Column(db.String(140), unique=True, nullable=False)
    subtitle = db.Column(db.String(160))
    description = db.Column(db.Text)
    # [{"label": "Fabric", "value": "100% organic cotton"}, ...]
    details = db.Column(db.JSON, nullable=False, default=list)
    care = db.Column(db.Text)
    size_guide = db.Column(db.String(20), nullable=False, default="none")
    # Money is stored as integer kobo (1 NGN = 100 kobo) to avoid floating point errors.
    price = db.Column(db.Integer, nullable=False)
    compare_at_price = db.Column(db.Integer)
    status = db.Column(db.String(20), nullable=False, default="draft", index=True)
    is_featured = db.Column(db.Boolean, nullable=False, default=False, index=True)
    category_id = db.Column(db.Integer, db.ForeignKey("categories.id", ondelete="SET NULL"), index=True)
    sold_count = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False, index=True)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    category = db.relationship("Category", back_populates="products")
    collections = db.relationship("Collection", secondary=product_collections, back_populates="products")
    images = db.relationship(
        "ProductImage", back_populates="product", cascade="all, delete-orphan", order_by="ProductImage.position"
    )
    variants = db.relationship(
        "ProductVariant", back_populates="product", cascade="all, delete-orphan", order_by="ProductVariant.position"
    )
    reviews = db.relationship("Review", back_populates="product", cascade="all, delete-orphan")

    __table_args__ = (
        db.CheckConstraint("price >= 0", name="price_non_negative"),
        db.CheckConstraint("compare_at_price IS NULL OR compare_at_price >= 0", name="compare_price_non_negative"),
        db.CheckConstraint("status IN ('draft', 'active', 'archived')", name="status_valid"),
    )

    @property
    def on_sale(self):
        return bool(self.compare_at_price and self.compare_at_price > self.price)

    @property
    def active_variants(self):
        return [v for v in self.variants if v.is_active]

    def card_dict(self):
        """Compact representation for grids and carousels."""
        variants = self.active_variants
        colors, seen = [], set()
        for variant in variants:
            if variant.color not in seen:
                seen.add(variant.color)
                colors.append({"name": variant.color, "hex": variant.color_hex})
        images = self.images[:2]
        return {
            "id": self.id,
            "name": self.name,
            "slug": self.slug,
            "subtitle": self.subtitle,
            "price": self.price,
            "compare_at_price": self.compare_at_price if self.on_sale else None,
            "on_sale": self.on_sale,
            "is_featured": self.is_featured,
            "is_new": (utcnow() - self.created_at).days <= 30,
            "category": {"name": self.category.name, "slug": self.category.slug} if self.category else None,
            "image": images[0].to_dict() if images else None,
            "hover_image": images[1].to_dict() if len(images) > 1 else None,
            "colors": colors,
            "sizes": list(dict.fromkeys(v.size for v in variants)),
            # Single-colour products can be added straight from a card, one tap per size.
            "quick_variants": [{"id": v.id, "size": v.size, "available": v.available} for v in variants]
            if len(colors) == 1 else [],
            "in_stock": any(v.available > 0 for v in variants),
            "total_available": sum(v.available for v in variants),
            "rating": self.rating_summary(),
        }

    def rating_summary(self):
        approved = [r.rating for r in self.reviews if r.status == "approved"]
        return {
            "average": round(sum(approved) / len(approved), 1) if approved else None,
            "count": len(approved),
        }

    def to_dict(self, admin=False):
        data = self.card_dict()
        data.update(
            description=self.description,
            details=self.details or [],
            care=self.care,
            size_guide=self.size_guide,
            images=[image.to_dict() for image in self.images],
            variants=[v.to_dict(admin=admin) for v in (self.variants if admin else self.active_variants)],
            collections=[{"id": c.id, "name": c.name, "slug": c.slug} for c in self.collections],
            created_at=iso(self.created_at),
        )
        if admin:
            data.update(
                status=self.status,
                category_id=self.category_id,
                compare_at_price=self.compare_at_price,
                sold_count=self.sold_count,
                updated_at=iso(self.updated_at),
            )
        return data


class Review(db.Model):
    __tablename__ = "reviews"

    id = db.Column(db.Integer, primary_key=True)
    product_id = db.Column(db.Integer, db.ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    rating = db.Column(db.Integer, nullable=False)
    title = db.Column(db.String(120))
    body = db.Column(db.Text)
    is_verified = db.Column(db.Boolean, nullable=False, default=False)
    status = db.Column(db.String(20), nullable=False, default="pending", index=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    product = db.relationship("Product", back_populates="reviews")
    user = db.relationship("User")

    __table_args__ = (
        db.UniqueConstraint("product_id", "user_id", name="uq_reviews_product_user"),
        db.CheckConstraint("rating BETWEEN 1 AND 5", name="rating_range"),
        db.CheckConstraint("status IN ('pending', 'approved', 'rejected')", name="status_valid"),
    )

    def to_dict(self, admin=False):
        first, _, last = (self.user.name or "Customer").partition(" ")
        data = {
            "id": self.id,
            "rating": self.rating,
            "title": self.title,
            "body": self.body,
            "is_verified": self.is_verified,
            "author": f"{first} {last[:1]}." if last else first,
            "created_at": iso(self.created_at),
        }
        if admin:
            data.update(
                status=self.status,
                product={"id": self.product.id, "name": self.product.name, "slug": self.product.slug},
                user={"id": self.user.id, "name": self.user.name, "email": self.user.email},
            )
        return data


class WishlistItem(db.Model):
    __tablename__ = "wishlist_items"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    product_id = db.Column(db.Integer, db.ForeignKey("products.id", ondelete="CASCADE"), nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    product = db.relationship("Product")

    __table_args__ = (db.UniqueConstraint("user_id", "product_id", name="uq_wishlist_user_product"),)
