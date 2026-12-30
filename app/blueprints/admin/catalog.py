"""Products, variants, images, categories and collections."""
from flask import request
from sqlalchemy import func, or_
from sqlalchemy.orm import selectinload

from app.blueprints.admin import admin_bp
from app.blueprints.admin.dashboard import low_stock_query
from app.extensions import db
from app.models import Category, Collection, OrderItem, Product, ProductImage, ProductVariant
from app.models.product import PRODUCT_STATUSES, SIZE_GUIDES
from app.services import inventory, storage
from app.utils.api import ApiError, json_body, ok, paginate
from app.utils.auth import current_user
from app.utils.common import slugify, unique_slug
from app.utils.validation import V

MAX_IMAGES = 12


def _product(product_id):
    product = db.session.get(Product, product_id)
    if not product:
        raise ApiError(404, "not_found", "We could not find that product.")
    return product


def _admin_card(product):
    return {
        **product.card_dict(),
        "status": product.status,
        "sold_count": product.sold_count,
        "variant_count": len(product.variants),
        "stock_on_hand": sum(v.stock_on_hand for v in product.variants),
    }


@admin_bp.get("/products")
def admin_products():
    query = Product.query.options(
        selectinload(Product.images), selectinload(Product.variants),
        selectinload(Product.category), selectinload(Product.reviews),
    )
    term = (request.args.get("q") or "").strip()
    if term:
        like = f"%{term}%"
        query = query.filter(or_(Product.name.ilike(like), Product.variants.any(ProductVariant.sku.ilike(like))))
    status = request.args.get("status")
    if status in PRODUCT_STATUSES:
        query = query.filter(Product.status == status)
    elif status != "all":
        query = query.filter(Product.status != "archived")
    if request.args.get("category_id", type=int):
        query = query.filter(Product.category_id == request.args.get("category_id", type=int))
    if request.args.get("low_stock") in ("1", "true"):
        query = query.filter(Product.id.in_(low_stock_query().with_entities(ProductVariant.product_id)))
    items, meta = paginate(query.order_by(Product.created_at.desc(), Product.id.desc()), _admin_card, 20, 100)
    return ok(items, meta=meta)


@admin_bp.get("/products/<int:product_id>")
def admin_product(product_id):
    return ok(_product(product_id).to_dict(admin=True))


def _product_fields(data, product=None):
    v = V(data)
    v.string("name", required=True, max_len=120, min_len=2)
    v.string("slug", max_len=140)
    v.string("subtitle", max_len=160, default=None)
    v.string("description", max_len=5000, default=None)
    v.string("care", max_len=2000, default=None)
    v.string("size_guide", choices=SIZE_GUIDES, default="none")
    v.integer("price", required=True, min_value=0, max_value=10**10)
    v.integer("compare_at_price", min_value=0, max_value=10**10, default=None)
    v.string("status", choices=PRODUCT_STATUSES, default="draft")
    v.boolean("is_featured", default=False)
    v.integer("category_id", min_value=1, default=None)
    v.list_of("collection_ids", int, default=[])
    v.list_of("details", dict, default=[], max_items=20)
    v.list_of("variants", dict, default=[], max_items=120)
    clean = v.clean
    if clean.get("category_id") and not db.session.get(Category, clean["category_id"]):
        v.fail("category_id", "Unknown category.")
    details = []
    for row in clean.get("details") or []:
        label, value = str(row.get("label", "")).strip()[:60], str(row.get("value", "")).strip()[:300]
        if label and value:
            details.append({"label": label, "value": value})
    clean["details"] = details
    if clean.get("status") == "active" and not (clean.get("variants") or (product and product.variants)):
        v.fail("status", "Add at least one size/colour variant before publishing.")
    return v, clean


def _sync_variants(product, rows, v, user):
    """Upsert variants. Stock of existing variants only changes through inventory adjustments."""
    existing = {variant.id: variant for variant in product.variants}
    seen_options, kept = set(), set()
    for index, row in enumerate(rows):
        rv = V(row)
        size = rv.string("size", required=True, max_len=20)
        color = rv.string("color", required=True, max_len=40)
        color_hex = rv.hex_color("color_hex") or "#8A8577"
        sku = rv.string("sku", max_len=64)
        price_override = rv.integer("price_override", min_value=0, max_value=10**10)
        stock = rv.integer("stock", min_value=0, max_value=1_000_000, default=0)
        active = rv.boolean("is_active", default=True)
        variant_id = rv.integer("id", min_value=1)
        if rv.errors:
            v.fail("variants", f"Variant {index + 1}: " + " ".join(f"{k}: {m}" for k, m in rv.errors.items()))
            continue
        option = (size.lower(), color.lower())
        if option in seen_options:
            v.fail("variants", f"Duplicate variant: {color} / {size}.")
            continue
        seen_options.add(option)

        variant = existing.get(variant_id) if variant_id else None
        if variant_id and not variant:
            v.fail("variants", f"Variant {index + 1} does not belong to this product.")
            continue
        if sku:
            clash = ProductVariant.query.filter(ProductVariant.sku == sku)
            if variant:
                clash = clash.filter(ProductVariant.id != variant.id)
            if clash.first():
                v.fail("variants", f"SKU {sku} is already in use.")
                continue
        if variant:
            variant.size, variant.color, variant.color_hex = size, color, color_hex
            variant.price_override, variant.is_active, variant.position = price_override, active, index
            if sku:
                variant.sku = sku
            kept.add(variant.id)
        else:
            variant = ProductVariant(size=size, color=color, color_hex=color_hex, price_override=price_override,
                                     is_active=active, position=index, sku=sku or _new_sku(product, color, size))
            product.variants.append(variant)
            db.session.flush()
            if stock:
                inventory.adjust(variant, stock, user=user, note="Opening stock", type_="initial")
    for variant_id, variant in existing.items():
        if variant_id in kept:
            continue
        if variant.stock_reserved:
            v.fail("variants", f"{variant.label} is reserved by open orders and cannot be removed.")
        elif db.session.query(OrderItem.id).filter_by(variant_id=variant_id).first():
            variant.is_active = False  # keep history intact; just stop selling it
        else:
            product.variants.remove(variant)


def _new_sku(product, color, size):
    base = f"CM-{product.id:04d}-{slugify(color)[:5]}-{slugify(size)}".upper()
    sku, n = base, 1
    while ProductVariant.query.filter_by(sku=sku).first():
        n += 1
        sku = f"{base}-{n}"
    return sku


def _save_product(product, data):
    v, clean = _product_fields(data, product)
    if v.errors:
        v.done()
    is_new = product.id is None
    for key in ("name", "subtitle", "description", "care", "size_guide", "price", "compare_at_price",
                "is_featured", "category_id", "details"):
        setattr(product, key, clean.get(key))
    product.slug = unique_slug(Product, slugify(clean.get("slug") or (product.slug if not is_new else clean["name"])),
                               exclude_id=product.id)
    product.collections = Collection.query.filter(Collection.id.in_(clean["collection_ids"] or [0])).all()
    if is_new:
        product.status = "draft"
        db.session.add(product)
    db.session.flush()
    if "variants" in data:
        _sync_variants(product, clean["variants"], v, current_user())
    product.status = clean["status"]
    if product.status == "active" and not [x for x in product.variants if x.is_active]:
        v.fail("status", "Add at least one active size/colour variant before publishing.")
    if v.errors:
        db.session.rollback()
        v.done()
    db.session.commit()
    return product


@admin_bp.post("/products")
def create_product():
    product = _save_product(Product(), json_body())
    return ok(product.to_dict(admin=True), status=201, message="Product created.")


@admin_bp.put("/products/<int:product_id>")
def update_product(product_id):
    product = _save_product(_product(product_id), json_body())
    return ok(product.to_dict(admin=True), message="Product saved.")


@admin_bp.patch("/products/<int:product_id>")
def patch_product(product_id):
    """Quick toggles from the product list: status and featured."""
    product = _product(product_id)
    v = V(json_body())
    status = v.string("status", choices=PRODUCT_STATUSES)
    featured = v.boolean("is_featured")
    v.done()
    if status:
        if status == "active" and not product.active_variants:
            raise ApiError(409, "not_publishable", "Add at least one active variant before publishing.")
        product.status = status
    if featured is not None:
        product.is_featured = featured
    db.session.commit()
    return ok(_admin_card(product), message="Product updated.")


@admin_bp.delete("/products/<int:product_id>")
def delete_product(product_id):
    """Products that appear on orders are archived rather than deleted, to preserve history."""
    product = _product(product_id)
    if db.session.query(OrderItem.id).filter_by(product_id=product.id).first() or any(
        v.stock_reserved for v in product.variants
    ):
        product.status = "archived"
        db.session.commit()
        return ok({"archived": True}, message="Product archived. It has order history, so it was not deleted.")
    for image in product.images:
        storage.delete_image(image.sizes)
    db.session.delete(product)
    db.session.commit()
    return ok({"archived": False}, message="Product deleted.")


# ---------------------------------------------------------------- images
@admin_bp.post("/products/<int:product_id>/images")
def upload_product_image(product_id):
    product = _product(product_id)
    if len(product.images) >= MAX_IMAGES:
        raise ApiError(409, "limit_reached", f"A product can have up to {MAX_IMAGES} images.")
    file = request.files.get("image")
    if not file:
        raise ApiError(422, "validation_error", "Choose an image to upload.", fields={"image": "Required."})
    stored = storage.save_image(file)
    image = ProductImage(
        url=stored["url"], sizes=stored["sizes"],
        alt=(request.form.get("alt") or product.name)[:200],
        color=(request.form.get("color") or None),
        position=max([i.position for i in product.images], default=-1) + 1,
    )
    product.images.append(image)
    db.session.commit()
    return ok(image.to_dict(), status=201, message="Image uploaded.")


@admin_bp.put("/products/<int:product_id>/images")
def update_product_images(product_id):
    """Reorder images and edit alt text / colour links: [{id, alt, color}, ...] in display order."""
    product = _product(product_id)
    v = V(json_body())
    rows = v.list_of("images", dict, default=[], max_items=MAX_IMAGES)
    v.done()
    by_id = {image.id: image for image in product.images}
    for position, row in enumerate(rows):
        image = by_id.get(row.get("id"))
        if not image:
            raise ApiError(422, "validation_error", "Unknown image in list.")
        image.position = position
        image.alt = (str(row.get("alt") or "")[:200]) or product.name
        image.color = (str(row.get("color") or "")[:40]) or None
    db.session.commit()
    db.session.refresh(product)
    return ok([image.to_dict() for image in product.images], message="Images updated.")


@admin_bp.delete("/products/<int:product_id>/images/<int:image_id>")
def delete_product_image(product_id, image_id):
    image = ProductImage.query.filter_by(id=image_id, product_id=product_id).first()
    if not image:
        raise ApiError(404, "not_found", "We could not find that image.")
    storage.delete_image(image.sizes)
    db.session.delete(image)
    db.session.commit()
    return ok(None, message="Image removed.")


@admin_bp.post("/uploads")
def upload_image():
    """General image upload for collections, categories and homepage content."""
    file = request.files.get("image")
    if not file:
        raise ApiError(422, "validation_error", "Choose an image to upload.", fields={"image": "Required."})
    return ok(storage.save_image(file), status=201, message="Image uploaded.")


# ---------------------------------------------------------------- categories & collections
def _taxonomy_routes(model, name, plural, extra_fields):
    def fields(data):
        v = V(data)
        v.string("name", required=True, max_len=80, min_len=2)
        v.string("slug", max_len=100)
        v.string("description", max_len=2000, default=None)
        v.string("image_url", max_len=500, default=None)
        v.integer("position", min_value=0, max_value=9999, default=0)
        v.boolean("is_active", default=True)
        extra_fields(v)
        return v.done()

    def find(item_id):
        item = db.session.get(model, item_id)
        if not item:
            raise ApiError(404, "not_found", f"We could not find that {name}.")
        return item

    def counts():
        if model is Category:
            return dict(db.session.query(Product.category_id, func.count(Product.id))
                        .filter(Product.status != "archived").group_by(Product.category_id).all())
        return {c.id: len([p for p in c.products if p.status != "archived"]) for c in model.query.all()}

    def list_items():
        totals = counts()
        rows = model.query.order_by(model.position, model.name).all()
        return ok([{**row.to_dict(), "product_count": totals.get(row.id, 0)} for row in rows])

    def save(item, data):
        clean = fields(data)
        slug_source = clean.pop("slug", None) or (item.slug if item.id else clean["name"])
        for key, value in clean.items():
            setattr(item, key, value)
        item.slug = unique_slug(model, slugify(slug_source), exclude_id=item.id)
        db.session.add(item)
        db.session.commit()
        return item

    def create_item():
        return ok(save(model(), json_body()).to_dict(), status=201, message=f"{name.capitalize()} created.")

    def update_item(item_id):
        return ok(save(find(item_id), json_body()).to_dict(), message=f"{name.capitalize()} saved.")

    def delete_item(item_id):
        item = find(item_id)
        db.session.delete(item)  # products keep existing; the link is simply cleared
        db.session.commit()
        return ok(None, message=f"{name.capitalize()} deleted.")

    admin_bp.add_url_rule(f"/{plural}", f"list_{plural}", list_items, methods=["GET"])
    admin_bp.add_url_rule(f"/{plural}", f"create_{name}", create_item, methods=["POST"])
    admin_bp.add_url_rule(f"/{plural}/<int:item_id>", f"update_{name}", update_item, methods=["PUT"])
    admin_bp.add_url_rule(f"/{plural}/<int:item_id>", f"delete_{name}", delete_item, methods=["DELETE"])


def _collection_extras(v):
    v.string("tagline", max_len=160, default=None)
    v.boolean("is_featured", default=False)


_taxonomy_routes(Category, "category", "categories", lambda v: None)
_taxonomy_routes(Collection, "collection", "collections", _collection_extras)
