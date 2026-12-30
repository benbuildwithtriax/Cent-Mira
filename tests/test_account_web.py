from app.extensions import db
from app.models import Order
from tests.conftest import variant_of
from tests.test_cart_checkout import add, place

ADDRESS = {"full_name": "Test Shopper", "phone": "+2348011112222", "line1": "4 Ring Road", "city": "Ibadan",
           "state": "Oyo"}


def test_account_requires_login(api):
    for path in ("/account/overview", "/account/addresses", "/account/orders", "/account/wishlist"):
        assert api.get(path).status_code == 401


def test_profile_preferences_and_overview(api, catalog):
    api.register()
    updated = api.patch("/account/profile", {"name": "Ada Lovelace", "phone": "+2348099998888"})
    assert updated.get_json()["data"]["user"]["name"] == "Ada Lovelace"
    assert api.patch("/account/profile", {"name": "A", "phone": "abc"}).status_code == 422
    prefs = api.put("/account/preferences", {"top_size": "M", "bottom_size": "32", "newsletter": True,
                                             "favourite_categories": ["outerwear"], "role": "admin"})
    saved = prefs.get_json()["data"]["user"]
    assert saved["preferences"]["top_size"] == "M" and "role" not in saved["preferences"]
    assert saved["role"] == "customer"
    overview = api.get("/account/overview").get_json()["data"]
    assert overview["order_count"] == 0 and overview["default_address"] is None


def test_address_book(api, other):
    api.register()
    first = api.post("/account/addresses", ADDRESS).get_json()["data"]
    assert first["is_default"] is True
    second = api.post("/account/addresses", {**ADDRESS, "label": "Work", "line1": "9 Awolowo Road",
                                             "is_default": True}).get_json()["data"]
    listing = {a["label"]: a["is_default"] for a in api.get("/account/addresses").get_json()["data"]}
    assert listing == {"Home": False, "Work": True}
    assert api.post("/account/addresses", {**ADDRESS, "state": "Narnia"}).status_code == 422
    assert api.put(f"/account/addresses/{first['id']}", {**ADDRESS, "city": "Ogbomosho"}).get_json()["data"]["city"] == "Ogbomosho"

    other.register(email="other@example.com")
    assert other.put(f"/account/addresses/{first['id']}", ADDRESS).status_code == 404   # not theirs
    assert other.delete(f"/account/addresses/{first['id']}").status_code == 404
    assert api.delete(f"/account/addresses/{second['id']}").status_code == 200
    assert api.get("/account/addresses").get_json()["data"][0]["is_default"] is True


def test_wishlist(api, catalog):
    api.register()
    jacket = catalog["jacket"]
    assert api.put(f"/account/wishlist/{jacket.id}").status_code == 200
    assert api.put(f"/account/wishlist/{jacket.id}").status_code == 200  # idempotent
    assert api.put(f"/account/wishlist/{catalog['draft'].id}").status_code == 404
    assert [p["name"] for p in api.get("/account/wishlist").get_json()["data"]] == ["Field Jacket"]
    assert api.get("/account/wishlist/ids").get_json()["data"] == [jacket.id]
    assert api.get("/products/field-jacket").get_json()["data"]["in_wishlist"] is True
    assert api.delete(f"/account/wishlist/{jacket.id}").status_code == 200
    assert api.get("/account/wishlist").get_json()["data"] == []


def test_order_history_is_private_and_address_can_be_saved(api, other, catalog):
    api.register()
    add(api, variant_of(catalog["jacket"]))
    number = place(api, payment_method="pay_on_delivery", save_address=True).get_json()["data"]["order"]["number"]
    orders = api.get("/account/orders").get_json()
    assert orders["meta"]["total"] == 1 and orders["data"][0]["number"] == number
    assert api.get(f"/orders/{number}").status_code == 200           # owner needs no token
    assert len(api.get("/account/addresses").get_json()["data"]) == 1
    assert api.get("/account/overview").get_json()["data"]["open_order_count"] == 1

    other.register(email="other@example.com")
    assert other.get("/account/orders").get_json()["data"] == []
    assert other.get(f"/orders/{number}").status_code == 404
    assert other.post(f"/orders/{number}/cancel").status_code == 404


def test_newsletter(api):
    assert api.post("/newsletter", {"email": "reader@example.com"}).status_code == 201
    assert api.post("/newsletter", {"email": "reader@example.com"}).status_code == 201  # no duplicate error leak
    assert api.post("/newsletter", {"email": "nope"}).status_code == 422


def test_health_robots_sitemap_and_security_headers(api, catalog):
    health = api.get("/health")
    assert health.status_code == 200 and health.get_json()["data"]["status"] == "ok"
    for header in ("X-Content-Type-Options", "X-Frame-Options", "Content-Security-Policy", "Referrer-Policy"):
        assert header in health.headers
    assert health.headers["Cache-Control"] == "no-store"
    robots = api.client.get("/robots.txt").get_data(as_text=True)
    assert "Disallow: /admin" in robots and "Sitemap:" in robots
    sitemap = api.client.get("/sitemap.xml").get_data(as_text=True)
    assert "/products/field-jacket" in sitemap and "secret-draft" not in sitemap
    assert api.get("/nothing-here").status_code == 404
    assert api.get("/nothing-here").get_json()["error"]["code"] == "not_found"


def test_server_rendered_seo_tags(app, api, catalog, tmp_path):
    (tmp_path / "index.html").write_text("<html><head><!--seo--><title>x</title><!--/seo--></head><body></body></html>")
    app.config["FRONTEND_DIST"] = str(tmp_path)
    page = api.client.get("/products/field-jacket")
    html = page.get_data(as_text=True)
    assert page.status_code == 200 and "<title>Field Jacket — Cent Mira</title>" in html
    assert 'property="og:type" content="product"' in html and '"@type": "Product"' in html
    assert '"price": "50000.00"' in html and "InStock" in html
    assert api.client.get("/products/secret-draft").status_code == 404
    assert 'content="noindex, nofollow"' in api.client.get("/admin/orders").get_data(as_text=True)
    assert api.client.get("/").status_code == 200
