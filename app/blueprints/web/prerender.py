"""Plain HTML for the storefront's public pages, placed inside the app's root element.

The storefront is a single-page app, so without this the first response has an empty body and a
crawler (or a visitor on a slow connection) sees nothing until the scripts run. The app replaces
this markup as soon as it starts. Only facts held in the database or the store settings appear
here, so it can never say more than the page itself does.
"""
from markupsafe import Markup, escape

from app.models import Category, Collection, Product
from app.services.settings import get_setting

LISTING_LIMIT = 60


def naira(kobo):
    return f"₦{kobo / 100:,.0f}"


def plain(text):
    """Settings mark emphasis with *asterisks*; plain HTML does not need them."""
    return (text or "").replace("*", "").strip()


def _link(href, text):
    return f'<a href="{escape(href)}">{escape(text)}</a>'


def _availability(product):
    variants = product.active_variants
    if not variants:
        return "Coming soon"
    return "In stock" if any(v.available > 0 for v in variants) else "Sold out"


def _product_list(products):
    if not products:
        return ""
    items = []
    for product in products:
        image = product.images[0] if product.images else None
        picture = ""
        if image:
            src = (image.sizes or {}).get("640") or (image.sizes or {}).get("480") or image.url
            picture = (f'<img src="{escape(src)}" alt="{escape(image.alt or product.name)}" '
                       'loading="lazy" decoding="async" width="320" height="400">')
        items.append(
            f'<li><a href="/products/{escape(product.slug)}">{picture}<span>{escape(product.name)}</span></a> '
            f"<span>{naira(product.price)}</span> <small>{_availability(product)}</small></li>"
        )
    return '<ul class="pre__grid">' + "".join(items) + "</ul>"


def _active_products():
    return Product.query.filter_by(status="active").order_by(Product.is_featured.desc(), Product.created_at.desc())


def _nav():
    categories = Category.query.filter_by(is_active=True).order_by(Category.position, Category.name).all()
    collections = Collection.query.filter_by(is_active=True).order_by(Collection.position, Collection.name).all()
    links = [_link("/shop", "Shop all")]
    links += [_link(f"/shop/{c.slug}", c.name) for c in categories]
    links.append(_link("/collections", "Collections"))
    links += [_link(f"/collections/{c.slug}", c.name) for c in collections]
    links += [_link("/about", "Our story"), _link("/help", "Delivery and help"), _link("/track-order", "Track an order")]
    return '<nav aria-label="Site">' + " ".join(links) + "</nav>"


def _crumbs(trail):
    return '<p class="pre__crumbs">' + " / ".join(_link(href, label) for href, label in trail) + "</p>"


def _home():
    hero, story = get_setting("hero"), get_setting("story")
    parts = [f"<h1>{escape(plain(hero.get('headline')))}</h1>"]
    if hero.get("subheadline"):
        parts.append(f"<p>{escape(plain(hero['subheadline']))}</p>")
    parts.append(f'<p>{_link(hero.get("cta_href") or "/shop", plain(hero.get("cta_label")) or "Shop the collection")}</p>')
    products = _active_products().limit(8).all()
    if products:
        parts.append("<h2>The collection</h2>" + _product_list(products))
    if story.get("headline"):
        parts.append(f"<h2>{escape(plain(story['headline']))}</h2>")
    if story.get("body"):
        parts.append(f"<p>{escape(story['body'])}</p>")
    parts.append("<p>Cent Mira is a Nigerian brand, for everyone in Nigeria. We deliver to every state.</p>")
    return "".join(parts)


def _listing(title, intro, products, trail):
    body = _crumbs(trail) + f"<h1>{escape(title)}</h1>"
    if intro:
        body += f"<p>{escape(intro)}</p>"
    return body + (_product_list(products) or "<p>New pieces are on the way.</p>")


def _product(product):
    trail = [("/", "Home"), ("/shop", "Shop")]
    if product.category:
        trail.append((f"/shop/{product.category.slug}", product.category.name))
    parts = [_crumbs(trail), f"<h1>{escape(product.name)}</h1>"]
    if product.subtitle:
        parts.append(f"<p>{escape(product.subtitle)}</p>")
    parts.append(f"<p><strong>{naira(product.price)}</strong> · {_availability(product)}</p>")
    sizes = list(dict.fromkeys(v.size for v in product.active_variants))
    if sizes:
        parts.append(f"<p>Sizes: {escape(', '.join(sizes))}</p>")
    for image in product.images[:6]:
        src = (image.sizes or {}).get("1200") or (image.sizes or {}).get("960") or image.url
        parts.append(f'<img src="{escape(src)}" alt="{escape(image.alt or product.name)}" '
                     'loading="lazy" decoding="async" width="600" height="750">')
    if product.description:
        parts.append(f"<p>{escape(product.description)}</p>")
    if product.details:
        rows = "".join(f"<dt>{escape(d.get('label', ''))}</dt><dd>{escape(d.get('value', ''))}</dd>"
                       for d in product.details)
        parts.append(f"<dl>{rows}</dl>")
    for collection in product.collections:
        parts.append(f"<p>Part of {_link(f'/collections/{collection.slug}', collection.name)}</p>")
    return "".join(parts)


def _about():
    story = get_setting("story")
    parts = [_crumbs([("/", "Home")]), f"<h1>{escape(plain(story.get('headline')) or 'Our story')}</h1>"]
    if story.get("body"):
        parts.append(f"<p>{escape(story['body'])}</p>")
    for point in story.get("points") or []:
        parts.append(f"<h2>{escape(point.get('title', ''))}</h2><p>{escape(point.get('text', ''))}</p>")
    return "".join(parts)


def _help():
    return (
        _crumbs([("/", "Home")]) + "<h1>Delivery, returns and help</h1>"
        "<p>Cent Mira delivers to every state in Nigeria. Choose your state at checkout to see the delivery "
        "options and the exact cost for your address before you pay.</p>"
        "<h2>How ordering works</h2>"
        "<p>Choose your piece and size, add it to your bag and check out. Payment is made securely by card, "
        "bank transfer or USSD. You get an order number straight away and can follow the order from payment "
        "to your door.</p>"
        f"<p>{_link('/track-order', 'Track an order')}</p>"
    )


def render(path):
    """HTML for the root element of a public storefront URL, or an empty string when the page has
    nothing worth showing before the app starts (private pages, unknown URLs)."""
    parts = [p for p in path.split("/") if p]
    body = ""
    if not parts:
        body = _home()
    elif parts[0] == "shop" and len(parts) == 1:
        body = _listing("Shop the collection",
                        "Every Cent Mira piece in one place. Secure checkout and delivery to every state in Nigeria.",
                        _active_products().limit(LISTING_LIMIT).all(), [("/", "Home")])
    elif parts[0] == "shop" and len(parts) == 2:
        category = Category.query.filter_by(slug=parts[1], is_active=True).first()
        if category:
            products = _active_products().filter(Product.category_id == category.id).limit(LISTING_LIMIT).all()
            body = _listing(category.name, category.description, products, [("/", "Home"), ("/shop", "Shop")])
    elif parts[0] == "collections" and len(parts) == 1:
        collections = Collection.query.filter_by(is_active=True).order_by(Collection.position, Collection.name).all()
        items = "".join(
            f"<li>{_link(f'/collections/{c.slug}', c.name)}{' — ' + str(escape(c.tagline)) if c.tagline else ''}</li>"
            for c in collections
        )
        body = _crumbs([("/", "Home")]) + f"<h1>Collections</h1><ul>{items}</ul>"
    elif parts[0] == "collections" and len(parts) == 2:
        collection = Collection.query.filter_by(slug=parts[1], is_active=True).first()
        if collection:
            products = [p for p in collection.products if p.status == "active"][:LISTING_LIMIT]
            intro = " ".join(filter(None, [collection.tagline, collection.description]))
            body = _listing(collection.name, intro, products, [("/", "Home"), ("/collections", "Collections")])
    elif parts[0] == "products" and len(parts) == 2:
        product = Product.query.filter_by(slug=parts[1], status="active").first()
        if product:
            body = _product(product)
    elif parts[0] == "about" and len(parts) == 1:
        body = _about()
    elif parts[0] == "help" and len(parts) == 1:
        body = _help()
    if not body:
        return ""
    header = f'<header><a class="pre__brand" href="/">Cent Mira</a>{_nav()}</header>'
    return Markup(f'<div class="pre">{header}<main>{body}</main></div>')
