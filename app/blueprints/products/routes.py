"""Public catalogue: browsing, search, filtering, product detail and reviews."""
from datetime import timedelta

from flask import request
from sqlalchemy import func, or_, select
from sqlalchemy.orm import selectinload

from app.blueprints.products import products_bp
from app.extensions import db, limiter
from app.models import (
    Category,
    Collection,
    Order,
    OrderItem,
    Product,
    ProductVariant,
    Review,
    WishlistItem,
    product_collections,
)
from app.utils.api import ApiError, json_body, ok, paginate
from app.utils.auth import current_user, login_required
from app.utils.common import utcnow
from app.utils.validation import V

SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL", "26", "28", "30", "32", "34", "36", "38", "40",
              "42", "S/M", "M/L", "L/XL", "One Size"]
SORTS = {
    "newest": [Product.created_at.desc(), Product.id.desc()],
    "price_asc": [Product.price.asc(), Product.id.asc()],
    "price_desc": [Product.price.desc(), Product.id.desc()],
    "best_selling": [Product.sold_count.desc(), Product.id.desc()],
    "featured": [Product.is_featured.desc(), Product.sold_count.desc(), Product.id.desc()],
}
CARD_LOAD = (
    selectinload(Product.images),
    selectinload(Product.variants),
    selectinload(Product.category),
    selectinload(Product.reviews),
)


def _csv(name):
    values = []
    for raw in request.args.getlist(name):
        values.extend(part.strip() for part in raw.split(",") if part.strip())
    return values[:30]


def _int_arg(name):
    raw = request.args.get(name)
    if raw in (None, ""):
        return None
    try:
        return max(0, int(raw))
    except ValueError:
        raise ApiError(400, "validation_error", f"{name} must be a whole number.")


def scope_query():
    """Products visible in the current browsing scope (search / category / collection)."""
    query = Product.query.filter(Product.status == "active")
    term = (request.args.get("q") or "").strip()[:80]
    if term:
        like = f"%{term}%"
        query = query.outerjoin(Category, Product.category_id == Category.id).filter(
            or_(Product.name.ilike(like), Product.subtitle.ilike(like), Product.description.ilike(like),
                Category.name.ilike(like))
        )
    category = request.args.get("category")
    if category:
        query = query.filter(Product.category.has(Category.slug == category))
    collection = request.args.get("collection")
    if collection:
        query = query.filter(Product.collections.any(Collection.slug == collection))
    return query


def filtered_query():
    query = scope_query()
    sizes, colors = _csv("size"), _csv("color")
    in_stock = request.args.get("in_stock") in ("1", "true")
    if sizes or colors or in_stock:
        # One variant must satisfy every chosen option, so "Clay + M + in stock" means exactly that.
        variant = select(ProductVariant.id).where(
            ProductVariant.product_id == Product.id, ProductVariant.is_active.is_(True)
        )
        if sizes:
            variant = variant.where(ProductVariant.size.in_(sizes))
        if colors:
            variant = variant.where(ProductVariant.color.in_(colors))
        if in_stock:
            variant = variant.where(ProductVariant.stock_on_hand - ProductVariant.stock_reserved > 0)
        query = query.filter(variant.exists())
    low, high = _int_arg("min_price"), _int_arg("max_price")
    if low is not None:
        query = query.filter(Product.price >= low)
    if high is not None:
        query = query.filter(Product.price <= high)
    if request.args.get("on_sale") in ("1", "true"):
        query = query.filter(Product.compare_at_price > Product.price)
    if request.args.get("featured") in ("1", "true"):
        query = query.filter(Product.is_featured.is_(True))
    if request.args.get("new") in ("1", "true"):
        query = query.filter(Product.created_at >= utcnow() - timedelta(days=30))
    return query


@products_bp.get("/products")
def list_products():
    slugs = _csv("slugs")
    if slugs:
        # Fixed set in the caller's order (used for "recently viewed").
        found = {p.slug: p for p in Product.query.filter(Product.status == "active", Product.slug.in_(slugs))
                 .options(*CARD_LOAD)}
        return ok([found[s].card_dict() for s in slugs if s in found])
    sort = request.args.get("sort", "featured")
    if sort not in SORTS:
        raise ApiError(400, "validation_error", "Unknown sort option.")
    query = filtered_query().options(*CARD_LOAD).order_by(*SORTS[sort])
    items, meta = paginate(query, lambda p: p.card_dict(), default_per_page=12, max_per_page=48)
    return ok(items, meta=meta)


@products_bp.get("/products/facets")
def facets():
    """Filter options for the current scope, independent of the filters already applied."""
    ids = scope_query().with_entities(Product.id).scalar_subquery()
    rows = (
        db.session.query(ProductVariant.size, ProductVariant.color, ProductVariant.color_hex)
        .filter(ProductVariant.product_id.in_(ids), ProductVariant.is_active.is_(True))
        .distinct()
        .all()
    )
    sizes = sorted({r.size for r in rows}, key=lambda s: (SIZE_ORDER.index(s) if s in SIZE_ORDER else 99, s))
    colors = {}
    for row in rows:
        colors.setdefault(row.color, row.color_hex)
    low, high, total = db.session.query(func.min(Product.price), func.max(Product.price), func.count(Product.id)).filter(
        Product.id.in_(ids)
    ).one()
    return ok({
        "sizes": sizes,
        "colors": [{"name": name, "hex": hex_} for name, hex_ in sorted(colors.items())],
        "price": {"min": low or 0, "max": high or 0},
        "total": total,
    })


@products_bp.get("/search/suggest")
@limiter.limit("120 per minute")
def suggest():
    term = (request.args.get("q") or "").strip()[:60]
    if len(term) < 2:
        return ok({"products": [], "categories": []})
    like = f"%{term}%"
    products = (
        Product.query.filter(Product.status == "active", or_(Product.name.ilike(like), Product.subtitle.ilike(like)))
        .options(*CARD_LOAD).order_by(Product.sold_count.desc()).limit(6).all()
    )
    categories = Category.query.filter(Category.is_active.is_(True), Category.name.ilike(like)).limit(4).all()
    return ok({
        "products": [p.card_dict() for p in products],
        "categories": [{"name": c.name, "slug": c.slug} for c in categories],
    })


def _active_product(slug):
    product = Product.query.filter_by(slug=slug, status="active").first()
    if not product:
        raise ApiError(404, "not_found", "We could not find that product.")
    return product


def related_products(product, limit=4):
    base = Product.query.filter(Product.status == "active", Product.id != product.id).options(*CARD_LOAD)
    related = []
    if product.category_id:
        related = base.filter(Product.category_id == product.category_id).order_by(
            Product.sold_count.desc()).limit(limit).all()
    if len(related) < limit:
        seen = [p.id for p in related] + [product.id]
        related += (
            Product.query.filter(Product.status == "active", Product.id.notin_(seen)).options(*CARD_LOAD)
            .order_by(Product.is_featured.desc(), Product.sold_count.desc()).limit(limit - len(related)).all()
        )
    return related


def _has_purchased(user, product):
    return db.session.query(OrderItem.id).join(Order).filter(
        Order.user_id == user.id, OrderItem.product_id == product.id,
        Order.payment_status == "paid", Order.status != "cancelled",
    ).first() is not None


@products_bp.get("/products/<slug>")
def product_detail(slug):
    product = _active_product(slug)
    user = current_user()
    data = product.to_dict()
    data["related"] = [p.card_dict() for p in related_products(product)]
    data["in_wishlist"] = bool(
        user and WishlistItem.query.filter_by(user_id=user.id, product_id=product.id).first()
    )
    mine = Review.query.filter_by(user_id=user.id, product_id=product.id).first() if user else None
    data["my_review"] = {"status": mine.status, "rating": mine.rating} if mine else None
    data["can_review"] = bool(user) and not mine
    return ok(data)


@products_bp.get("/products/<slug>/reviews")
def product_reviews(slug):
    product = _active_product(slug)
    query = Review.query.filter_by(product_id=product.id, status="approved").order_by(Review.created_at.desc())
    items, meta = paginate(query, lambda r: r.to_dict(), default_per_page=6, max_per_page=30)
    breakdown = dict(
        db.session.query(Review.rating, func.count(Review.id))
        .filter_by(product_id=product.id, status="approved").group_by(Review.rating).all()
    )
    meta["summary"] = product.rating_summary()
    meta["breakdown"] = {str(star): breakdown.get(star, 0) for star in range(5, 0, -1)}
    return ok(items, meta=meta)


@products_bp.post("/products/<slug>/reviews")
@login_required
@limiter.limit("10 per hour")
def create_review(slug):
    product = _active_product(slug)
    user = current_user()
    v = V(json_body())
    v.integer("rating", required=True, min_value=1, max_value=5)
    v.string("title", max_len=120)
    v.string("body", required=True, max_len=2000, min_len=10)
    clean = v.done()
    if Review.query.filter_by(user_id=user.id, product_id=product.id).first():
        raise ApiError(409, "already_reviewed", "You have already reviewed this product.")
    review = Review(product_id=product.id, user_id=user.id, rating=clean["rating"], title=clean.get("title"),
                    body=clean["body"], is_verified=_has_purchased(user, product), status="pending")
    db.session.add(review)
    db.session.commit()
    return ok(review.to_dict(), status=201, message="Thank you — your review will appear once it has been approved.")


@products_bp.get("/categories")
def categories():
    counts = dict(
        db.session.query(Product.category_id, func.count(Product.id))
        .filter(Product.status == "active").group_by(Product.category_id).all()
    )
    rows = Category.query.filter_by(is_active=True).order_by(Category.position, Category.name).all()
    return ok([{**c.to_dict(), "product_count": counts.get(c.id, 0)} for c in rows])


def collection_counts():
    return dict(
        db.session.query(product_collections.c.collection_id, func.count(Product.id))
        .join(Product, Product.id == product_collections.c.product_id)
        .filter(Product.status == "active").group_by(product_collections.c.collection_id).all()
    )


@products_bp.get("/collections")
def collections():
    counts = collection_counts()
    rows = Collection.query.filter_by(is_active=True).order_by(Collection.position, Collection.name).all()
    return ok([{**c.to_dict(), "product_count": counts.get(c.id, 0)} for c in rows])


@products_bp.get("/collections/<slug>")
def collection_detail(slug):
    collection = Collection.query.filter_by(slug=slug, is_active=True).first()
    if not collection:
        raise ApiError(404, "not_found", "We could not find that collection.")
    return ok({**collection.to_dict(), "product_count": collection_counts().get(collection.id, 0)})


@products_bp.get("/categories/<slug>")
def category_detail(slug):
    category = Category.query.filter_by(slug=slug, is_active=True).first()
    if not category:
        raise ApiError(404, "not_found", "We could not find that category.")
    return ok(category.to_dict())
