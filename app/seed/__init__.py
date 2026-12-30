"""Development seed. Orders are generated through the real checkout and payment services,
so stock levels, the inventory ledger and sales figures are all internally consistent."""
import json
import os
import random
from datetime import timedelta
from pathlib import Path

from flask import current_app

from app.extensions import db
from app.models import (
    Address, Cart, CartItem, Category, Collection, Coupon, InventoryTransaction, NewsletterSubscriber, Order,
    OrderEvent, Payment, Product, ProductImage, ProductVariant, Review, ShippingMethod, SiteSetting, User,
    WishlistItem,
)
from app.seed import data
from app.services import inventory
from app.services import orders as order_service
from app.services.settings import DEFAULTS, set_setting
from app.utils.common import random_token, slugify, utcnow

MANIFEST = json.loads((Path(__file__).parent / "images" / "manifest.json").read_text(encoding="utf-8"))
DEMO_DOMAIN = "@example.com"
ADMIN_EMAIL = "admin@centmira.test"


def image_url(name, width="1280"):
    sizes = MANIFEST[name]["sizes"]
    return sizes.get(width) or sizes[max(sizes, key=int)]


def _reset():
    for model in (InventoryTransaction, Review, WishlistItem, CartItem, Cart, Payment, OrderEvent, Order,
                  ProductImage, ProductVariant):
        db.session.query(model).delete()
    db.session.execute(db.text("DELETE FROM order_items"))
    db.session.execute(db.text("DELETE FROM product_collections"))
    for model in (Product, Category, Collection, Coupon, ShippingMethod, SiteSetting, NewsletterSubscriber, Address):
        db.session.query(model).delete()
    User.query.filter(User.email.like(f"%{DEMO_DOMAIN}")).delete(synchronize_session=False)
    db.session.commit()


def _catalogue(now):
    categories = {}
    for position, (name, description, image) in enumerate(data.CATEGORIES):
        categories[name] = Category(name=name, slug=slugify(name), description=description,
                                    image_url=image_url(image, "960"), position=position)
    collections = {}
    for position, (name, tagline, description, image, featured) in enumerate(data.COLLECTIONS):
        collections[name] = Collection(name=name, slug=slugify(name), tagline=tagline, description=description,
                                       image_url=image_url(image), is_featured=featured, position=position)
    db.session.add_all([*categories.values(), *collections.values()])
    db.session.flush()

    for spec in data.PRODUCTS:
        product = Product(
            name=spec["name"], slug=slugify(spec["name"]), subtitle=spec["subtitle"],
            description=spec["description"], details=[{"label": k, "value": v} for k, v in spec["details"]],
            care=spec["care"], size_guide=spec["guide"], price=spec["price"] * 100,
            compare_at_price=spec["compare"] * 100 if spec["compare"] else None, status="active",
            is_featured=spec["featured"], category=categories[spec["category"]],
            collections=[collections[name] for name in spec["collections"]],
            created_at=now - timedelta(days=spec["days_ago"]),
        )
        db.session.add(product)
        db.session.flush()
        position = 0
        multi = len(spec["colors"]) > 1
        for color, images in spec["colors"].items():
            for name in images:
                product.images.append(ProductImage(
                    url=image_url(name), sizes=MANIFEST[name]["sizes"], position=position,
                    alt=f"{spec['name']} in {color.lower()}", color=color if multi else None))
                position += 1
        index = 0
        for color in spec["colors"]:
            for size in spec["sizes"]:
                variant = ProductVariant(size=size, color=color, color_hex=data.COLORS[color], position=index,
                                         sku=f"CM-{product.id:03d}-{color[:3]}-{slugify(size)}".upper())
                product.variants.append(variant)
                db.session.flush()
                # Middle sizes carry more stock, like a real size curve.
                middle = 1 - abs(spec["sizes"].index(size) - (len(spec["sizes"]) - 1) / 2) / max(len(spec["sizes"]), 1)
                inventory.adjust(variant, max(2, round(spec["stock"] * (0.5 + middle))), note="Opening stock",
                                 type_="initial")
                index += 1
    db.session.add_all(ShippingMethod(**row) for row in data.SHIPPING)
    db.session.add_all(Coupon(**row) for row in data.COUPONS)
    for key in DEFAULTS:
        set_setting(key, dict(DEFAULTS[key]))
    set_setting("hero", {**DEFAULTS["hero"], "image_url": image_url("editorial-hero"),
                         "image_alt": "Model in a clay organza wrap standing in dense green foliage"})
    set_setting("campaign", {**DEFAULTS["campaign"], "image_url": image_url("editorial-portrait")})
    set_setting("story", {**DEFAULTS["story"], "image_url": image_url("editorial-story")})
    db.session.commit()


def _users(now, rng):
    admin = User.query.filter_by(email=ADMIN_EMAIL).first()
    admin_password = None
    if not admin:
        admin_password = os.getenv("SEED_ADMIN_PASSWORD") or "CentMira-Admin-2026"
        admin = User(email=ADMIN_EMAIL, name="Mira Admin", role="admin")
        admin.set_password(admin_password)
        db.session.add(admin)
    customers = []
    for index, (name, email, state, city) in enumerate(data.CUSTOMERS):
        user = User(name=name, email=email, phone=f"+23480{rng.randint(10000000, 99999999)}", role="customer",
                    created_at=now - timedelta(days=rng.randint(5, 75)))
        user.set_password(os.getenv("SEED_CUSTOMER_PASSWORD") or "Shopper-2026")
        user.addresses.append(Address(label="Home", full_name=name, phone=user.phone,
                                      line1=f"{rng.randint(2, 88)} {rng.choice(['Admiralty Way', 'Herbert Macaulay Way', 'Awolowo Road', 'Aminu Kano Crescent', 'Ogui Road', 'Ring Road'])}",
                                      city=city, state=state, is_default=True))
        customers.append(user)
    db.session.add_all(customers)
    db.session.commit()
    return admin, customers, admin_password


def _backdate(order, placed, rng):
    """Shift an order and its history into the past so charts have something to show."""
    shift = utcnow() - placed
    for column in ("created_at", "paid_at", "shipped_at", "delivered_at", "cancelled_at", "refunded_at"):
        value = getattr(order, column)
        if value:
            setattr(order, column, value - shift)
    for step, event in enumerate(order.events):
        event.created_at = placed + timedelta(hours=step * rng.randint(2, 20))
    for payment in order.payments:
        payment.created_at, payment.verified_at = placed, placed + timedelta(minutes=3)
    InventoryTransaction.query.filter_by(order_id=order.id).update({"created_at": placed})
    if order.shipped_at:
        order.shipped_at = placed + timedelta(days=1)
    if order.delivered_at:
        order.delivered_at = placed + timedelta(days=rng.randint(2, 5))


def _orders(customers, rng, count=64):
    variants = ProductVariant.query.join(Product).filter(Product.status == "active").all()
    weights = [3 if v.product.is_featured else 1 for v in variants]
    methods = ShippingMethod.query.all()
    created = 0
    for index in range(count):
        user = rng.choice(customers[:5] if rng.random() < 0.45 else customers)  # a few repeat customers
        address = user.addresses[0]
        days_ago = int(abs(rng.gauss(0, 22))) % 60 if index > 3 else 0
        placed = utcnow() - timedelta(days=days_ago, hours=rng.randint(0, 9), minutes=rng.randint(0, 59))

        cart = Cart(token=random_token(24))
        db.session.add(cart)
        picks = {v.id: v for v in rng.choices(variants, weights=weights, k=rng.choice([1, 1, 2, 2, 3]))}
        for variant in picks.values():
            if variant.available >= 3:
                cart.items.append(CartItem(variant_id=variant.id, quantity=1 if rng.random() < 0.8 else 2))
        if not cart.items:
            db.session.rollback()
            continue
        db.session.flush()
        method = rng.choice([m for m in methods if m.serves(address.state) and not m.is_pickup])
        pay_on_delivery = address.state == "Lagos" and rng.random() < 0.2
        order, _ = order_service.place_order(cart, user, {
            "email": user.email, "phone": user.phone, "full_name": user.name, "line1": address.line1,
            "city": address.city, "state": address.state, "shipping_method_id": method.id,
            "payment_method": "pay_on_delivery" if pay_on_delivery else "online",
        })
        db.session.delete(cart)

        fate = rng.random() if days_ago > 0 else 1.0
        if order.payment_method == "online":
            if days_ago == 0 and index == 0:
                pass  # leave one fresh order awaiting payment
            elif fate < 0.07:
                order_service.cancel_order(order, reason="Payment was not completed in time.")
            else:
                payment = Payment(order_id=order.id, provider="mock", reference=f"{order.number}-SEED{index:03d}",
                                  amount=order.total, status="success", channel="card", verified_at=utcnow(),
                                  gateway_response="Approved (seed)")
                db.session.add(payment)
                db.session.flush()
                order_service.mark_paid(order)
        if order.status == "confirmed":
            actor = "admin:seed"
            if days_ago >= 4 or (days_ago >= 2 and fate < 0.8):
                order_service.set_fulfilment(order, "shipped", actor, carrier="GIG Logistics",
                                             tracking_number=f"GIG{rng.randint(10**8, 10**9)}")
                order_service.set_fulfilment(order, "delivered", actor)
                if order.payment_method == "pay_on_delivery":
                    order_service.mark_paid(order)
            elif days_ago >= 1 and fate < 0.6:
                order_service.set_fulfilment(order, "shipped", actor, carrier="GIG Logistics",
                                             tracking_number=f"GIG{rng.randint(10**8, 10**9)}")
            elif fate < 0.5:
                order_service.set_fulfilment(order, "packed", actor)
        db.session.flush()
        _backdate(order, placed, rng)
        db.session.commit()
        created += 1
    return created


def _reviews(rng):
    delivered = Order.query.filter_by(status="completed").all()
    seen = set()
    for order in delivered:
        for item in order.items:
            key = (order.user_id, item.product_id)
            if key in seen or rng.random() > 0.55:
                continue
            seen.add(key)
            rating, title, body = rng.choice(data.REVIEWS)
            db.session.add(Review(product_id=item.product_id, user_id=order.user_id, rating=rating, title=title,
                                  body=body, is_verified=True, status="approved",
                                  created_at=(order.delivered_at or utcnow()) + timedelta(days=1)))
    db.session.commit()
    return len(seen)


def _finishing_touches(admin, rng):
    """Create a few low-stock and sold-out variants so alerts and filters have real data."""
    variants = ProductVariant.query.filter(ProductVariant.stock_reserved == 0).all()
    for variant in rng.sample(variants, 9):
        target = rng.choice([0, 0, 1, 2, 3, 4])
        if variant.stock_on_hand > target:
            inventory.adjust(variant, target - variant.stock_on_hand, user=admin, note="Stock count correction")
    db.session.add_all(NewsletterSubscriber(email=f"reader{n}{DEMO_DOMAIN}", source="footer") for n in range(1, 8))
    db.session.commit()


def run_seed(reset=False, with_orders=True):
    if Product.query.first() and not reset:
        yield "The catalogue already has products. Use `flask seed --reset` to replace the demo data."
        return
    current_app.config["MAIL_SUPPRESS"] = True
    rng = random.Random(2026)
    now = utcnow()
    if reset:
        _reset()
        yield "Cleared existing demo data."
    _catalogue(now)
    yield f"Loaded {Product.query.count()} products, {ProductVariant.query.count()} variants."
    admin, customers, admin_password = _users(now, rng)
    if with_orders:
        yield f"Created {_orders(customers, rng)} demo orders."
        yield f"Added {_reviews(rng)} reviews."
        _finishing_touches(admin, rng)
    current_app.config["MAIL_SUPPRESS"] = False
    yield ""
    yield "Demo accounts (development only - never use these in production):"
    if admin_password:
        yield f"  Admin     {ADMIN_EMAIL}  /  {admin_password}"
    else:
        yield f"  Admin     {ADMIN_EMAIL}  (existing account, password unchanged)"
    yield f"  Customer  {data.CUSTOMERS[0][1]}  /  {os.getenv('SEED_CUSTOMER_PASSWORD') or 'Shopper-2026'}"
