"""Storefront content: site chrome, homepage sections and newsletter sign-up."""
from datetime import timedelta

from flask import current_app
from sqlalchemy import func

from app.blueprints.content import content_bp
from app.blueprints.products.routes import CARD_LOAD, collection_counts
from app.extensions import db, limiter
from app.models import Category, Collection, NewsletterSubscriber, Order, OrderItem, Product, Review
from app.services.settings import NIGERIAN_STATES, all_settings, public_store
from app.utils.api import json_body, ok
from app.utils.common import utcnow
from app.utils.validation import V


@content_bp.get("/health")
@limiter.exempt
def health():
    db.session.execute(db.text("SELECT 1"))
    return ok({"status": "ok", "service": "cent-mira-api"})


@content_bp.get("/site")
def site():
    """Everything the storefront shell needs on first paint."""
    settings = all_settings()
    categories = Category.query.filter_by(is_active=True).order_by(Category.position, Category.name).all()
    collections = Collection.query.filter_by(is_active=True).order_by(Collection.position, Collection.name).all()
    return ok({
        "store": public_store(),
        "announcement": settings["announcement"],
        "categories": [c.to_dict() for c in categories],
        "collections": [c.to_dict() for c in collections],
        "states": NIGERIAN_STATES,
        "payment_provider": current_app.config["PAYMENT_PROVIDER"],
        "currency": "NGN",
        # Lets the storefront avoid promising emails that cannot be sent yet.
        "email_enabled": bool(current_app.config.get("SMTP_HOST")) and not current_app.config.get("MAIL_SUPPRESS"),
    })


def _cards(query, limit):
    return [p.card_dict() for p in query.options(*CARD_LOAD).limit(limit).all()]


def trending_products(limit=8, days=30):
    """Most units sold in recent paid orders, topped up with featured pieces when sales are thin."""
    since = utcnow() - timedelta(days=days)
    rows = (
        db.session.query(OrderItem.product_id, func.sum(OrderItem.quantity).label("units"))
        .join(Order)
        .filter(Order.created_at >= since, Order.status != "cancelled", OrderItem.product_id.isnot(None))
        .group_by(OrderItem.product_id).order_by(func.sum(OrderItem.quantity).desc()).limit(limit * 2).all()
    )
    ids = [row.product_id for row in rows]
    found = {p.id: p for p in Product.query.filter(Product.id.in_(ids), Product.status == "active").options(*CARD_LOAD)}
    products = [found[i] for i in ids if i in found][:limit]
    if len(products) < limit:
        extra = (
            Product.query.filter(Product.status == "active", Product.id.notin_([p.id for p in products] or [0]))
            .options(*CARD_LOAD).order_by(Product.is_featured.desc(), Product.created_at.desc())
            .limit(limit - len(products)).all()
        )
        products += extra
    return [p.card_dict() for p in products]


@content_bp.get("/home")
def home():
    settings = all_settings()
    active = Product.query.filter(Product.status == "active")
    counts = collection_counts()
    featured_collections = (
        Collection.query.filter_by(is_active=True, is_featured=True).order_by(Collection.position).limit(4).all()
    )
    reviews = (
        Review.query.filter(Review.status == "approved", Review.rating >= 4, Review.body.isnot(None))
        .order_by(Review.created_at.desc()).limit(6).all()
    )
    return ok({
        "hero": settings["hero"],
        "campaign": settings["campaign"],
        "story": settings["story"],
        "new_arrivals": _cards(active.order_by(Product.created_at.desc(), Product.id.desc()), 8),
        "best_sellers": _cards(active.order_by(Product.sold_count.desc(), Product.id.desc()), 8),
        "featured": _cards(active.filter(Product.is_featured.is_(True)).order_by(Product.sold_count.desc()), 6),
        "trending": trending_products(8),
        "collections": [{**c.to_dict(), "product_count": counts.get(c.id, 0)} for c in featured_collections],
        "reviews": [
            {**r.to_dict(), "product": {"name": r.product.name, "slug": r.product.slug}} for r in reviews
        ],
    })


@content_bp.post("/newsletter")
@limiter.limit("10 per hour")
def subscribe():
    v = V(json_body())
    address = v.email("email")
    source = v.string("source", max_len=40, default="footer")
    v.done()
    if not NewsletterSubscriber.query.filter_by(email=address).first():
        db.session.add(NewsletterSubscriber(email=address, source=source))
        db.session.commit()
    return ok(None, status=201, message="You're on the list. Look out for our next drop.")
