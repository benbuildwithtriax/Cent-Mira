"""Everything that is not the JSON API: media files, robots/sitemap, and the single-page
storefront with per-route SEO tags injected on the server."""
import json
from pathlib import Path

from flask import Response, current_app, redirect, request, send_from_directory
from markupsafe import escape

from app.blueprints.web import prerender, web_bp
from app.extensions import limiter
from app.models import Category, Collection, Product
from app.services.settings import get_setting, public_store

SEED_IMAGES = Path(__file__).resolve().parents[2] / "seed" / "images"
YEAR = 60 * 60 * 24 * 365
PRIVATE_PREFIXES = ("/account", "/admin", "/checkout", "/bag", "/pay", "/orders", "/login", "/register",
                    "/forgot-password", "/reset-password")
DEFAULT_DESCRIPTION = (
    "Cent Mira is a Nigerian fashion and lifestyle brand inspired by growth, ambition, self-expression "
    "and abundance. Free Lifestyle pieces, delivered nationwide."
)
TAGLINE = "Wear your story. Live your freedom."
POSITIONING = "Contemporary Nigerian Fashion"
MONTH = 60 * 60 * 24 * 30
HERO_PRELOAD = (
    '<link rel="preload" as="image" type="image/webp" fetchpriority="high" '
    'href="/brand/library/editorial/mailers-seated-1200.webp" '
    'imagesrcset="/brand/library/editorial/mailers-seated-640.webp 640w, '
    '/brand/library/editorial/mailers-seated-1200.webp 1200w, '
    '/brand/library/editorial/mailers-seated-1800.webp 1800w" imagesizes="(min-width: 900px) 38vw, 88vw">'
)
SHARE_IMAGE = "/brand/og-image.jpg"


@web_bp.get("/health")
@limiter.exempt
def legacy_health():
    return redirect("/api/v1/health")


@web_bp.get("/media/uploads/<path:filename>")
def uploaded_media(filename):
    return send_from_directory(current_app.config["UPLOAD_DIR"], filename, max_age=YEAR)


@web_bp.get("/media/seed/<path:filename>")
def seed_media(filename):
    return send_from_directory(SEED_IMAGES, filename, max_age=YEAR)


@web_bp.get("/robots.txt")
def robots():
    base = current_app.config["PUBLIC_URL"]
    lines = ["User-agent: *", "Allow: /"]
    lines += [f"Disallow: {prefix}" for prefix in PRIVATE_PREFIXES + ("/api/",)]
    lines.append(f"Sitemap: {base}/sitemap.xml")
    return Response("\n".join(lines) + "\n", mimetype="text/plain")


@web_bp.get("/sitemap.xml")
def sitemap():
    base = current_app.config["PUBLIC_URL"]
    urls = [("/", None), ("/shop", None), ("/collections", None), ("/about", None), ("/help", None)]
    urls += [(f"/shop/{c.slug}", None) for c in Category.query.filter_by(is_active=True)]
    urls += [(f"/collections/{c.slug}", None) for c in Collection.query.filter_by(is_active=True)]
    urls += [(f"/products/{p.slug}", p.updated_at) for p in Product.query.filter_by(status="active")]
    body = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for path, modified in urls:
        lastmod = f"<lastmod>{modified.date().isoformat()}</lastmod>" if modified else ""
        body.append(f"<url><loc>{escape(base + path)}</loc>{lastmod}</url>")
    body.append("</urlset>")
    return Response("\n".join(body), mimetype="application/xml")


# ---------------------------------------------------------------- SEO
def _absolute(url):
    if not url:
        return None
    return url if url.startswith("http") else current_app.config["PUBLIC_URL"] + url


def _summary(text, limit=158):
    """A meta description: one line, cut at a word, never mid-word."""
    text = " ".join((text or "").split())
    if len(text) <= limit:
        return text
    return text[:limit].rsplit(" ", 1)[0].rstrip(",.;:—-") + "…"


def seo_for(path):
    """Title, description, image and structured data for a storefront URL. Returns (meta, status)."""
    base = current_app.config["PUBLIC_URL"]
    store = public_store()
    name = store.get("name") or "Cent Mira"

    def crumbs(*trail):
        """BreadcrumbList for (label, path) pairs, home first."""
        return {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": i, "name": label, "item": base + href}
            for i, (label, href) in enumerate((("Home", "/"),) + trail, start=1)]}

    meta = {"title": f"{name} | {POSITIONING}", "description": DEFAULT_DESCRIPTION,
            "image": _absolute(SHARE_IMAGE), "type": "website", "url": base + path, "robots": None, "ld": None}
    status = 200
    parts = [p for p in path.split("/") if p]

    if path.startswith(PRIVATE_PREFIXES):
        meta["robots"] = "noindex, nofollow"
        meta["title"] = name
    elif not parts:
        hero = get_setting("hero")
        meta["image"] = _absolute(hero.get("image_url") or SHARE_IMAGE)
        if not hero.get("image_url"):
            # Start fetching the opening photograph before the app's scripts have even run.
            meta["preload"] = HERO_PRELOAD
        organization = {"@context": "https://schema.org", "@type": "Organization", "name": name, "url": base,
                        "logo": _absolute("/brand/logo/lockup.svg"), "slogan": TAGLINE,
                        "areaServed": {"@type": "Country", "name": "Nigeria"}}
        if store.get("support_email"):
            organization["email"] = store["support_email"]
        if store.get("support_phone"):
            organization["telephone"] = store["support_phone"]
        if store.get("instagram"):
            organization["sameAs"] = [store["instagram"]]
        meta["ld"] = [
            organization,
            {"@context": "https://schema.org", "@type": "WebSite", "name": name, "url": base,
             "potentialAction": {"@type": "SearchAction", "target": base + "/shop?q={search_term_string}",
                                 "query-input": "required name=search_term_string"}},
        ]
    elif parts[0] == "products" and len(parts) == 2:
        product = Product.query.filter_by(slug=parts[1], status="active").first()
        if not product:
            meta["title"], meta["robots"], status = f"Page not found | {name}", "noindex", 404
        else:
            image = product.images[0] if product.images else None
            rating = product.rating_summary()
            in_stock = any(v.available > 0 for v in product.active_variants)
            meta.update(
                title=f"{product.name} | {name}",
                description=_summary(f"{product.name} by {name}, {prerender.naira(product.price)}. "
                                     f"{product.description or product.subtitle or ''}"),
                image=_absolute(image.url) if image else meta["image"],
                type="product",
            )
            ld = {
                "@context": "https://schema.org", "@type": "Product", "name": product.name,
                "description": product.description or product.subtitle, "sku": f"CM-{product.id:04d}",
                "image": [_absolute(i.url) for i in product.images[:6]],
                "brand": {"@type": "Brand", "name": name},
                "offers": {
                    "@type": "Offer", "url": base + path, "priceCurrency": "NGN",
                    "itemCondition": "https://schema.org/NewCondition",
                    "seller": {"@type": "Organization", "name": name},
                    "eligibleRegion": {"@type": "Country", "name": "Nigeria"},
                    "price": f"{product.price / 100:.2f}",
                    "availability": "https://schema.org/" + ("InStock" if in_stock else "OutOfStock"),
                },
            }
            if rating["count"]:
                ld["aggregateRating"] = {"@type": "AggregateRating", "ratingValue": rating["average"],
                                         "reviewCount": rating["count"]}
            if product.category:
                ld["category"] = product.category.name
                trail = (("Shop", "/shop"), (product.category.name, f"/shop/{product.category.slug}"),
                         (product.name, path))
            else:
                trail = (("Shop", "/shop"), (product.name, path))
            meta["ld"] = [ld, crumbs(*trail)]
    elif parts[0] == "shop":
        meta["title"] = f"Shop the collection | {name}"
        meta["ld"] = [crumbs(("Shop", "/shop"))]
        meta["description"] = (f"Shop {name}: streetwear and lifestyle pieces made to be worn your way. "
                               "Secure checkout and delivery to every state in Nigeria.")
        if len(parts) == 2:
            category = Category.query.filter_by(slug=parts[1], is_active=True).first()
            if category:
                meta.update(title=f"{category.name} | {name}",
                            description=_summary(f"{category.description or category.name} Shop {name} "
                                                 f"{category.name.lower()}, delivered across Nigeria."),
                            image=_absolute(category.image_url) or meta["image"],
                            ld=[crumbs(("Shop", "/shop"), (category.name, path))])
            else:
                meta["title"], meta["robots"], status = f"Page not found | {name}", "noindex", 404
        if request.args:
            meta["robots"] = "noindex, follow"  # filtered listings are not canonical pages
            meta["url"] = base + path
    elif parts[0] == "collections":
        meta["title"] = f"Collections | {name}"
        meta["ld"] = [crumbs(("Collections", "/collections"))]
        meta["description"] = (f"Explore the {name} collections: curated edits, distinctive pieces and limited "
                               "releases, delivered nationwide.")
        if len(parts) == 2:
            collection = Collection.query.filter_by(slug=parts[1], is_active=True).first()
            if collection:
                meta.update(title=f"{collection.name} | {name}",
                            description=_summary(collection.description or collection.tagline or DEFAULT_DESCRIPTION),
                            image=_absolute(collection.image_url) or meta["image"],
                            ld=[crumbs(("Collections", "/collections"), (collection.name, path))])
            else:
                meta["title"], meta["robots"], status = f"Page not found | {name}", "noindex", 404
    elif parts[0] == "about":
        meta["title"] = f"Our story | {name}"
        meta["description"] = _summary(get_setting("story").get("body") or DEFAULT_DESCRIPTION)
        meta["ld"] = [crumbs(("Our story", "/about"))]
    elif parts[0] == "help":
        meta["title"] = f"Delivery, returns & help | {name}"
        meta["ld"] = [crumbs(("Help", "/help"))]
        meta["description"] = (f"How ordering from {name} works: nationwide delivery across Nigeria, payment, "
                               "order tracking, returns and sizing.")
    elif parts[0] in ("track-order",):
        meta["title"] = f"Track an order | {name}"
        meta["robots"] = "noindex, follow"
    else:
        meta["title"], meta["robots"], status = f"Page not found | {name}", "noindex", 404
    return meta, status


def render_seo(meta):
    e = escape
    tags = [
        f"<title>{e(meta['title'])}</title>",
        f'<meta name="description" content="{e(meta["description"])}">',
        f'<link rel="canonical" href="{e(meta["url"])}">',
        '<meta property="og:site_name" content="Cent Mira">',
        '<meta property="og:locale" content="en_NG">',
        f'<meta property="og:type" content="{e(meta["type"])}">',
        f'<meta property="og:title" content="{e(meta["title"])}">',
        f'<meta property="og:description" content="{e(meta["description"])}">',
        f'<meta property="og:url" content="{e(meta["url"])}">',
        f'<meta name="twitter:title" content="{e(meta["title"])}">',
        f'<meta name="twitter:description" content="{e(meta["description"])}">',
        f'<meta name="twitter:card" content="{"summary_large_image" if meta["image"] else "summary"}">',
    ]
    if meta["image"]:
        tags.append(f'<meta property="og:image" content="{e(meta["image"])}">')
        tags.append(f'<meta name="twitter:image" content="{e(meta["image"])}">')
    if meta.get("preload"):
        tags.append(meta["preload"])
    if meta["robots"]:
        tags.append(f'<meta name="robots" content="{e(meta["robots"])}">')
    for block in meta["ld"] or []:
        payload = json.dumps(block, ensure_ascii=False).replace("</", "<\\/")
        tags.append(f'<script type="application/ld+json">{payload}</script>')
    return "\n    ".join(tags)


@web_bp.get("/", defaults={"path": ""})
@web_bp.get("/<path:path>")
def storefront(path):
    if path.startswith("api/"):
        from app.utils.api import error_response

        return error_response(404, "not_found", "Unknown API endpoint.")
    dist = Path(current_app.config["FRONTEND_DIST"])
    index = dist / "index.html"
    if not index.exists():
        return Response(
            "The Cent Mira API is running, but the storefront has not been built.\n"
            "Development: cd frontend && npm install && npm run dev  (http://localhost:5173)\n"
            "Production:  cd frontend && npm run build\n",
            mimetype="text/plain",
        )
    if path and (dist / path).is_file():
        # Hashed build assets never change; everything else is revalidated.
        if path.startswith("assets/"):
            max_age = YEAR
        else:
            max_age = MONTH if path.startswith("brand/") else 3600
        return send_from_directory(dist, path, max_age=max_age)
    meta, status = seo_for("/" + path)
    html = index.read_text(encoding="utf-8")
    start, end = html.find("<!--seo-->"), html.find("<!--/seo-->")
    if start != -1 and end != -1:
        html = html[:start] + render_seo(meta) + html[end + len("<!--/seo-->"):]
    if status == 200 and not meta["robots"]:
        # Real content for crawlers and slow connections; the app replaces it when it starts.
        html = html.replace('<div id="root"></div>', f'<div id="root">{prerender.render("/" + path)}</div>', 1)
    response = Response(html, status=status, mimetype="text/html")
    response.headers["Cache-Control"] = "no-cache"
    return response
