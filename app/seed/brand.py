"""The real Cent Mira catalogue, taken from the founder's brand material.

Only what that material states is recorded here: the names of the looks, their prices and their
photographs. Sizes and stock are not in it, so each piece is created without variants; it shows on
the storefront as "Coming soon" until sizes and stock are added in Admin -> Products.
"""
from app.extensions import db
from app.models import Category, Collection, Product, ProductImage, SiteSetting
from app.utils.common import slugify

MARKER = "brand_catalogue"  # site_settings key recording that the catalogue was loaded once
PHOTO_MARKER = "brand_photos_2"  # ... and that the second delivery of photographs was added once
WIDTHS = ("640", "1200", "1800")


def photo_sizes(name, widths=WIDTHS):
    return {width: f"/brand/photos/{name}-{width}.webp" for width in widths}


def photo_url(name, width="1200"):
    return f"/brand/photos/{name}-{width}.webp"


def photo(name, alt):
    """A photograph from the first delivery (frontend/public/brand/photos)."""
    return {"url": photo_url(name, "1800"), "sizes": photo_sizes(name), "alt": alt}


def library_photo(path, alt, widths=WIDTHS):
    """A photograph from the library (frontend/public/brand/library), e.g. "studio/tee-held-back-print"."""
    sizes = {width: f"/brand/library/{path}-{width}.webp" for width in widths}
    return {"url": sizes[widths[-1]], "sizes": sizes, "alt": alt}


COLLECTION = {
    "name": "Free Lifestyle",
    "tagline": "Wear your story. Live your freedom.",
    "description": (
        "Discover the Cent Mira lifestyle collection, where individuality meets confidence and every piece "
        "tells a story. Designed for those who embrace growth, ambition and the freedom to express themselves."
    ),
    "image": "campaign-poster",
}

CATEGORIES = [
    ("Tees", "Cent Mira tees, with the monogram up front and the story on the back.", "look-01-back"),
    ("Singlets", "The signature singlet, cut to move.", "look-02"),
]

# Prices are in naira, exactly as published by Cent Mira.
PRODUCTS = [
    {
        "name": "Look 01 — Black Tee",
        "subtitle": "The black tee, monogram on the chest",
        "category": "Tees",
        "price": 39023,
        "description": (
            "Look 01. A black tee worn loose, with the Cent Mira monogram on the chest. Turn around and the "
            "back tells the rest: the cherub and monogram print, framed in barbed wire."
        ),
        "details": [("Colour", "Black"), ("Front", "Cent Mira monogram on the chest"),
                    ("Back", "Cherub and monogram print in a barbed wire frame")],
        "images": [
            photo("look-01-front", "Look 01: black Cent Mira tee with the monogram on the chest, front view"),
            photo("look-01-back", "Look 01: black Cent Mira tee with the cherub and monogram print, back view"),
            library_photo("studio/tee-held-back-print",
                          "Look 01: the black Cent Mira tee held up to show its back print, with a Cent Mira mailer"),
        ],
    },
    {
        "name": "Look 02 — Ash Signature Singlet",
        "subtitle": "The signature singlet in ash",
        "category": "Singlets",
        "price": 25566,
        "description": (
            "Look 02. The Cent Mira signature singlet in ash, finished with black trim at the neck and arms "
            "and a small monogram at the centre of the chest."
        ),
        "details": [("Colour", "Ash with black trim"), ("Front", "Cent Mira monogram at the centre of the chest")],
        "images": [
            photo("look-02", "Look 02: ash Cent Mira signature singlet with black trim, front view"),
            library_photo("products/look-02-monogram-detail",
                          "Look 02, detail: the monogram at the centre of the chest and the black trim at the neck",
                          widths=("640", "1104")),
        ],
    },
]


def load_brand_catalogue(once=False):
    """Create the brand's categories, collection and pieces if they are missing. Existing rows are
    never changed. With `once`, nothing happens if the catalogue has been loaded before, so pieces
    the owner later removes are not brought back. Yields progress lines."""
    if once and db.session.get(SiteSetting, MARKER):
        yield "Brand catalogue was loaded before; nothing to do."
        return

    categories = {}
    for position, (name, description, image) in enumerate(CATEGORIES):
        category = Category.query.filter_by(slug=slugify(name)).first()
        if not category:
            category = Category(name=name, slug=slugify(name), description=description,
                                image_url=photo_url(image), position=position)
            db.session.add(category)
            yield f"Added category: {name}"
        categories[name] = category

    collection = Collection.query.filter_by(slug=slugify(COLLECTION["name"])).first()
    if not collection:
        collection = Collection(name=COLLECTION["name"], slug=slugify(COLLECTION["name"]),
                                tagline=COLLECTION["tagline"], description=COLLECTION["description"],
                                image_url=photo_url(COLLECTION["image"]), is_featured=True, position=0)
        db.session.add(collection)
        yield f"Added collection: {COLLECTION['name']}"
    db.session.flush()

    for spec in PRODUCTS:
        slug = slugify(spec["name"])
        if Product.query.filter_by(slug=slug).first():
            yield f"Kept existing piece: {spec['name']}"
            continue
        product = Product(
            name=spec["name"], slug=slug, subtitle=spec["subtitle"], description=spec["description"],
            details=[{"label": label, "value": value} for label, value in spec["details"]],
            size_guide="tops", price=spec["price"] * 100, status="active", is_featured=True,
            category=categories[spec["category"]], collections=[collection],
        )
        for position, image in enumerate(spec["images"]):
            product.images.append(ProductImage(position=position, **image))
        db.session.add(product)
        yield f"Added piece: {spec['name']} (no sizes or stock yet)"

    if not db.session.get(SiteSetting, MARKER):
        db.session.add(SiteSetting(key=MARKER, value={"loaded": True}))
    db.session.commit()
    yield "Done. Add sizes and stock for each piece in Admin -> Products to open it for orders."


def add_new_brand_photos(once=False):
    """Give the brand's pieces any photograph listed above that they do not have yet.

    For a store that loaded the catalogue before the newer photographs existed. A photograph is
    added after the ones already there; nothing is removed, reordered or renamed, and pieces the
    owner deleted stay deleted. With `once`, it runs a single time, so a photograph the owner
    later removes in the admin is not put back. Yields progress lines."""
    if once and db.session.get(SiteSetting, PHOTO_MARKER):
        yield "New brand photographs were added before; nothing to do."
        return
    for spec in PRODUCTS:
        product = Product.query.filter_by(slug=slugify(spec["name"])).first()
        if not product:
            continue
        have = {image.url for image in product.images}
        position = max((image.position for image in product.images), default=-1)
        for image in spec["images"]:
            if image["url"] in have:
                continue
            position += 1
            product.images.append(ProductImage(position=position, **image))
            yield f"Added a photograph to {spec['name']}: {image['url']}"
    if not db.session.get(SiteSetting, PHOTO_MARKER):
        db.session.add(SiteSetting(key=PHOTO_MARKER, value={"added": True}))
    db.session.commit()
    yield "Brand photographs are up to date."
