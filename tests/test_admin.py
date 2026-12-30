import threading

from app import create_app
from app.extensions import db
from app.models import InventoryTransaction, Order, Product, ProductVariant, User
from app.services import inventory
from tests.conftest import ApiClient, checkout_payload, make_product, png_bytes, variant_of
from tests.test_cart_checkout import add, pay, place, stock

PRODUCT = {
    "name": "Moss Overshirt", "price": 4200000, "status": "active", "description": "Soft twill overshirt.",
    "size_guide": "tops", "details": [{"label": "Fabric", "value": "Cotton twill"}],
    "variants": [
        {"size": "M", "color": "Moss", "color_hex": "#6B7A3A", "stock": 4},
        {"size": "L", "color": "Moss", "color_hex": "#6B7A3A", "stock": 2},
    ],
}


def test_admin_api_is_closed_to_guests_and_customers(api, catalog):
    for path in ("/admin/dashboard", "/admin/products", "/admin/orders", "/admin/customers", "/admin/settings"):
        assert api.get(path).status_code == 401
    api.register()
    for path in ("/admin/dashboard", "/admin/products", "/admin/orders", "/admin/customers", "/admin/settings"):
        assert api.get(path).status_code == 403
    assert api.post("/admin/products", PRODUCT).status_code == 403
    assert api.patch("/admin/customers/1", {"role": "admin"}).status_code == 403
    assert User.query.filter_by(role="admin").count() == 0


def test_product_create_update_and_publish_rules(admin, api, catalog):
    created = admin.post("/admin/products", {**PRODUCT, "category_id": catalog["outerwear"].id})
    assert created.status_code == 201
    product = created.get_json()["data"]
    assert product["slug"] == "moss-overshirt" and len(product["variants"]) == 2
    assert product["variants"][0]["stock_on_hand"] == 4 and product["variants"][0]["sku"]
    assert api.get("/products/moss-overshirt").status_code == 200
    assert InventoryTransaction.query.filter_by(type="initial", note="Opening stock").count() >= 2

    no_variants = admin.post("/admin/products", {"name": "Empty", "price": 100, "status": "active", "variants": []})
    assert no_variants.status_code == 422 and "status" in no_variants.get_json()["error"]["fields"]
    assert admin.post("/admin/products", {"name": "X", "price": -5}).status_code == 422
    duplicate = admin.post("/admin/products", {**PRODUCT, "name": "Dup", "variants": PRODUCT["variants"][:1] * 2})
    assert duplicate.status_code == 422

    # Update: rename a variant, add one, drop one. Existing stock is not touched by product edits.
    variants = product["variants"]
    payload = {**PRODUCT, "price": 4500000, "compare_at_price": 5000000, "variants": [
        {"id": variants[0]["id"], "size": "M", "color": "Moss", "color_hex": "#6B7A3A", "stock": 999},
        {"size": "XL", "color": "Moss", "color_hex": "#6B7A3A", "stock": 1},
    ]}
    updated = admin.put(f"/admin/products/{product['id']}", payload).get_json()["data"]
    assert updated["price"] == 4500000 and updated["on_sale"] is True
    assert [(v["size"], v["stock_on_hand"]) for v in updated["variants"]] == [("M", 4), ("XL", 1)]

    assert admin.patch(f"/admin/products/{product['id']}", {"status": "draft"}).status_code == 200
    assert api.get("/products/moss-overshirt").status_code == 404


def test_delete_archives_products_with_order_history(admin, api, catalog):
    add(api, variant_of(catalog["jacket"]))
    place(api, payment_method="pay_on_delivery")
    archived = admin.delete(f"/admin/products/{catalog['jacket'].id}").get_json()
    assert archived["data"]["archived"] is True
    assert db.session.get(Product, catalog["jacket"].id).status == "archived"
    assert Order.query.one().items[0].product_name == "Field Jacket"  # history intact
    removed = admin.delete(f"/admin/products/{catalog['draft'].id}").get_json()
    assert removed["data"]["archived"] is False and db.session.get(Product, catalog["draft"].id) is None


def test_image_upload_validation(admin, app, catalog, tmp_path):
    app.config["UPLOAD_DIR"] = str(tmp_path)
    product_id = catalog["jacket"].id
    good = admin.client.post(f"/api/v1/admin/products/{product_id}/images", headers=admin._headers(),
                             data={"image": (png_bytes((1200, 1500)), "../../evil.png"), "alt": "Front"},
                             content_type="multipart/form-data")
    assert good.status_code == 201
    image = good.get_json()["data"]
    assert set(image["sizes"]) == {"480", "960"} and image["url"].endswith("-960.webp")
    files = [f.name for f in tmp_path.iterdir()]
    assert len(files) == 2 and all(name.endswith(".webp") and "evil" not in name for name in files)
    assert admin.client.get(image["url"]).status_code == 200

    fake = admin.client.post(f"/api/v1/admin/products/{product_id}/images", headers=admin._headers(),
                             data={"image": (__import__("io").BytesIO(b"<?php echo 1; ?>"), "shell.php.png")},
                             content_type="multipart/form-data")
    assert fake.status_code == 422 and fake.get_json()["error"]["code"] == "invalid_image"
    tiny = admin.client.post(f"/api/v1/admin/products/{product_id}/images", headers=admin._headers(),
                             data={"image": (png_bytes((50, 50)), "tiny.png")}, content_type="multipart/form-data")
    assert tiny.status_code == 422

    removed = admin.delete(f"/admin/products/{product_id}/images/{image['id']}")
    assert removed.status_code == 200 and list(tmp_path.iterdir()) == []


def test_inventory_adjustments_and_ledger(admin, api, catalog):
    variant = variant_of(catalog["jacket"])
    add(api, variant, 2)
    place(api)  # reserves 2
    too_low = admin.post(f"/admin/inventory/{variant.id}/adjust", {"set_to": 1})
    assert too_low.status_code == 409 and too_low.get_json()["error"]["code"] == "stock_conflict"
    assert admin.post(f"/admin/inventory/{variant.id}/adjust", {"delta": 1, "set_to": 3}).status_code == 422
    ok = admin.post(f"/admin/inventory/{variant.id}/adjust", {"delta": 10, "note": "Restock delivery"})
    assert ok.get_json()["data"]["stock_on_hand"] == 15 and ok.get_json()["data"]["available"] == 13
    ledger = admin.get(f"/admin/inventory/transactions?variant_id={variant.id}").get_json()["data"]
    assert [t["type"] for t in ledger] == ["adjustment", "reserve", "initial"]
    assert ledger[0]["actor"] == "Boss" and ledger[0]["on_hand_after"] == 15

    report = admin.get("/admin/inventory?level=low").get_json()
    assert all(row["available"] <= 5 for row in report["data"])
    assert variant.id not in [row["id"] for row in report["data"]]  # 13 available: no longer low
    assert report["meta"]["summary"]["reserved"] == 2
    export = admin.get("/admin/inventory/export.csv")
    assert export.mimetype == "text/csv" and "Field Jacket" in export.get_data(as_text=True)


def test_order_lifecycle_from_the_back_office(admin, api, catalog):
    variant = variant_of(catalog["jacket"])
    add(api, variant, 2)
    data = place(api).get_json()["data"]
    number = data["order"]["number"]

    assert admin.post(f"/admin/orders/{number}/fulfilment", {"status": "shipped"}).status_code == 409  # unpaid
    assert admin.post(f"/admin/orders/{number}/status", {"status": "confirmed"}).status_code == 409    # needs payment
    assert admin.post(f"/admin/orders/{number}/mark-paid").status_code == 409                           # online order
    pay(api, data["payment"]["reference"])

    listing = admin.get(f"/admin/orders?q={number}").get_json()
    assert listing["meta"]["total"] == 1 and listing["data"][0]["payment_status"] == "paid"
    assert admin.get("/admin/orders?view=to_fulfil").get_json()["meta"]["total"] == 1

    assert admin.post(f"/admin/orders/{number}/fulfilment", {"status": "packed"}).status_code == 200
    shipped = admin.post(f"/admin/orders/{number}/fulfilment",
                         {"status": "shipped", "carrier": "GIG", "tracking_number": "GIG123"}).get_json()["data"]
    assert shipped["fulfilment_status"] == "shipped" and shipped["tracking_number"] == "GIG123"
    assert admin.post(f"/admin/orders/{number}/fulfilment", {"status": "packed"}).status_code == 409    # no going back
    assert admin.post(f"/admin/orders/{number}/status", {"status": "cancelled"}).status_code == 409     # already shipped
    delivered = admin.post(f"/admin/orders/{number}/fulfilment", {"status": "delivered"}).get_json()["data"]
    assert delivered["status"] == "completed" and delivered["delivered_at"]

    refund = admin.post(f"/admin/orders/{number}/refund", {"restock": True, "note": "Returned"}).get_json()["data"]
    assert refund["payment_status"] == "refunded" and refund["refund_amount"] == refund["total"]
    assert stock(variant) == (5, 0)  # returned units are back on the shelf
    assert admin.post(f"/admin/orders/{number}/refund", {}).status_code == 409

    public = api.get(f"/orders/{number}?token={data['order_token']}").get_json()["data"]
    assert [e["type"] for e in public["events"]] == ["placed", "paid", "packed", "shipped", "delivered", "refunded"]
    assert "admin_note" not in public and "payments" not in public
    detail = admin.get(f"/admin/orders/{number}").get_json()["data"]
    assert detail["payments"][0]["status"] == "success" and detail["stock_state"] == "restored"


def test_admin_cancel_hold_and_pay_on_delivery(admin, api, catalog):
    variant = variant_of(catalog["jacket"])
    add(api, variant)
    number = place(api, payment_method="pay_on_delivery").get_json()["data"]["order"]["number"]
    assert admin.post(f"/admin/orders/{number}/status", {"status": "on_hold", "reason": "Address check"}).status_code == 200
    assert admin.post(f"/admin/orders/{number}/fulfilment", {"status": "packed"}).status_code == 409  # on hold
    assert admin.post(f"/admin/orders/{number}/status", {"status": "confirmed"}).status_code == 200
    paid = admin.post(f"/admin/orders/{number}/mark-paid").get_json()["data"]
    assert paid["payment_status"] == "paid"
    cancelled = admin.post(f"/admin/orders/{number}/status", {"status": "cancelled", "reason": "Customer request"})
    assert cancelled.get_json()["data"]["payment_status"] == "refund_pending"
    assert stock(variant) == (5, 0)
    assert admin.post(f"/admin/orders/{number}/note", {"note": "Refund via transfer"}).status_code == 200
    assert admin.get("/admin/orders/export.csv").status_code == 200


def test_dashboard_figures_come_from_the_database(admin, api, other, catalog):
    add(api, variant_of(catalog["jacket"]), 2)
    first = place(api).get_json()["data"]
    pay(api, first["payment"]["reference"])
    add(other, variant_of(catalog["dress"]))
    place(other, email="second@example.com")  # unpaid
    data = admin.get("/admin/dashboard?days=7").get_json()["data"]
    assert data["period"]["revenue"] == first["order"]["total"]
    assert data["period"]["orders"] == 2 and data["period"]["paid_orders"] == 1
    assert data["totals"]["awaiting_payment"] == 1 and data["totals"]["to_fulfil"] == 1
    assert data["totals"]["products"] == 3 and data["totals"]["active_products"] == 2
    assert len(data["series"]) == 7 and data["series"][-1]["revenue"] == first["order"]["total"]
    assert data["best_sellers"][0] == {"product_id": catalog["jacket"].id, "name": "Field Jacket", "units": 2,
                                       "revenue": 10000000}
    assert data["revenue_by_category"] == [{"category": "Outerwear", "revenue": 10000000}]
    assert {row["product"]["name"] for row in data["low_stock"]} == {"Clay Dress", "Field Jacket"}


def test_customer_management(admin, api, catalog):
    api.register()
    add(api, variant_of(catalog["jacket"]))
    place(api, payment_method="pay_on_delivery")
    add(api, variant_of(catalog["jacket"]))
    place(api, payment_method="pay_on_delivery")
    customer = User.query.filter_by(email="shopper@example.com").one()

    rows = admin.get("/admin/customers?segment=repeat").get_json()["data"]
    assert [r["email"] for r in rows] == ["shopper@example.com"] and rows[0]["order_count"] == 2
    profile = admin.get(f"/admin/customers/{customer.id}").get_json()["data"]
    assert len(profile["orders"]) == 2 and profile["is_repeat"] is True and profile["total_spent"] > 0

    assert admin.patch(f"/admin/customers/{customer.id}", {"is_active": False}).status_code == 200
    assert api.get("/account/overview").status_code == 401  # session ended immediately
    boss = User.query.filter_by(role="admin").one()
    assert admin.patch(f"/admin/customers/{boss.id}", {"role": "customer"}).status_code == 409
    assert admin.patch(f"/admin/customers/{boss.id}", {"is_active": False}).status_code == 409


def test_coupons_shipping_reviews_and_settings(admin, api, catalog):
    bad = admin.post("/admin/coupons", {"code": "BIG", "type": "percent", "value": 150})
    assert bad.status_code == 422
    coupon = admin.post("/admin/coupons", {"code": "launch 20", "type": "percent", "value": 20}).get_json()["data"]
    assert coupon["code"] == "LAUNCH20"
    assert admin.post("/admin/coupons", {"code": "LAUNCH20", "type": "percent", "value": 5}).status_code == 422
    assert admin.put(f"/admin/coupons/{coupon['id']}", {"code": "LAUNCH20", "type": "percent", "value": 20,
                                                        "is_active": False}).status_code == 200
    add(api, variant_of(catalog["jacket"]))
    assert api.post("/cart/coupon", {"code": "LAUNCH20"}).status_code == 422  # disabled

    method = admin.post("/admin/shipping-methods", {"name": "Abuja Express", "price": 600000,
                                                    "states": ["FCT - Abuja"]}).get_json()["data"]
    assert admin.post("/admin/shipping-methods", {"name": "Bad", "price": 1, "states": ["Mars"]}).status_code == 422
    listed = api.get("/shipping-methods?state=FCT - Abuja").get_json()["data"]["methods"]
    assert "Abuja Express" in [m["name"] for m in listed]
    assert admin.delete(f"/admin/shipping-methods/{method['id']}").status_code == 200

    saved = admin.put("/admin/settings/announcement", {"enabled": True, "messages": ["Hello Lagos", "  "]})
    assert saved.get_json()["data"]["messages"] == ["Hello Lagos"]
    assert api.get("/site").get_json()["data"]["announcement"]["messages"] == ["Hello Lagos"]
    hero = admin.put("/admin/settings/hero", {"headline": "New season", "cta_href": "https://evil.example"})
    assert hero.status_code == 422
    assert admin.put("/admin/settings/hero", {"headline": "New season", "cta_href": "/shop",
                                              "junk": "<script>"}).get_json()["data"]["headline"] == "New season"
    assert "junk" not in api.get("/home").get_json()["data"]["hero"]
    assert admin.put("/admin/settings/nope", {}).status_code == 404

    api.register()
    api.post("/products/field-jacket/reviews", {"rating": 4, "body": "Nice and sturdy jacket."})
    review = admin.get("/admin/reviews?status=pending").get_json()["data"][0]
    assert admin.patch(f"/admin/reviews/{review['id']}", {"status": "approved"}).status_code == 200
    assert api.get("/products/field-jacket").get_json()["data"]["rating"]["count"] == 1

    category = admin.post("/admin/categories", {"name": "Knitwear"}).get_json()["data"]
    assert category["slug"] == "knitwear"
    assert admin.post("/admin/categories", {"name": "Knitwear"}).get_json()["data"]["slug"] == "knitwear-2"
    collection = admin.post("/admin/collections", {"name": "Rainy Days", "is_featured": True}).get_json()["data"]
    assert admin.put(f"/admin/collections/{collection['id']}", {"name": "Rainy Days", "tagline": "Stay dry"}
                     ).get_json()["data"]["tagline"] == "Stay dry"
    assert admin.delete(f"/admin/categories/{catalog['outerwear'].id}").status_code == 200
    assert db.session.get(Product, catalog["jacket"].id).category_id is None


def test_concurrent_reservations_never_oversell(tmp_path):
    """Twelve buyers race for five units on a real (file-backed) database."""
    path = (tmp_path / "race.db").as_posix()
    app = create_app("testing", {"SQLALCHEMY_DATABASE_URI": f"sqlite:///{path}"})
    with app.app_context():
        db.create_all()
        variant_id = variant_of(make_product("Race Tee", 1000000, stock=5, sizes=("M",))).id
    wins, errors = [], []

    def buyer():
        try:
            with app.app_context():
                variant = db.session.get(ProductVariant, variant_id)
                won = inventory.reserve(variant, 1)
                db.session.commit()
                wins.append(won)
        except Exception as exc:  # pragma: no cover - surfaced through the assertion below
            errors.append(exc)

    threads = [threading.Thread(target=buyer) for _ in range(12)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    with app.app_context():
        variant = db.session.get(ProductVariant, variant_id)
        assert not errors
        assert wins.count(True) == 5 and wins.count(False) == 7
        assert (variant.stock_on_hand, variant.stock_reserved, variant.available) == (5, 5, 0)
        db.session.remove()
        db.engine.dispose()
