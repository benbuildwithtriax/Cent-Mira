from app.extensions import db
from app.models import Review, User
from tests.conftest import make_product, variant_of


def names(response):
    return [p["name"] for p in response.get_json()["data"]]


def test_listing_shows_only_active_products(api, catalog):
    response = api.get("/products")
    assert response.status_code == 200
    assert sorted(names(response)) == ["Clay Dress", "Field Jacket"]
    assert response.get_json()["meta"]["total"] == 2


def test_filters_work_together(api, catalog):
    make_product("Sold Out Tee", 1500000, stock=0, sizes=("M",), colors=("Olive",))
    assert names(api.get("/products?category=dresses")) == ["Clay Dress"]
    assert names(api.get("/products?collection=dry-season")) == ["Clay Dress"]
    assert names(api.get("/products?color=Clay")) == ["Clay Dress"]
    assert sorted(names(api.get("/products?size=M"))) == ["Field Jacket", "Sold Out Tee"]
    assert names(api.get("/products?size=M&in_stock=1")) == ["Field Jacket"]
    assert names(api.get("/products?size=S&color=Olive")) == []  # no single variant matches both
    assert names(api.get("/products?min_price=4000000")) == ["Field Jacket"]
    assert names(api.get("/products?max_price=2000000")) == ["Sold Out Tee"]
    assert names(api.get("/products?on_sale=1")) == ["Clay Dress"]
    assert names(api.get("/products?featured=1")) == ["Field Jacket"]
    assert names(api.get("/products?q=jacket")) == ["Field Jacket"]
    assert names(api.get("/products?q=dresses")) == ["Clay Dress"]  # category name matches too


def test_sorting_and_pagination(api, catalog):
    assert names(api.get("/products?sort=price_asc")) == ["Clay Dress", "Field Jacket"]
    assert names(api.get("/products?sort=price_desc")) == ["Field Jacket", "Clay Dress"]
    page = api.get("/products?sort=price_asc&per_page=1&page=2")
    assert names(page) == ["Field Jacket"] and page.get_json()["meta"]["pages"] == 2
    assert api.get("/products?sort=bogus").status_code == 400


def test_facets_reflect_the_scope(api, catalog):
    facets = api.get("/products/facets").get_json()["data"]
    assert facets["sizes"] == ["S", "M", "L"]
    assert {c["name"] for c in facets["colors"]} == {"Clay", "Olive"}
    assert facets["price"] == {"min": 3000000, "max": 5000000}
    scoped = api.get("/products/facets?category=dresses").get_json()["data"]
    assert scoped["sizes"] == ["S"] and scoped["total"] == 1


def test_product_detail_has_variants_and_hides_drafts(api, catalog):
    detail = api.get("/products/field-jacket").get_json()["data"]
    assert len(detail["variants"]) == 2 and detail["variants"][0]["available"] == 5
    assert "stock_on_hand" not in detail["variants"][0]  # internal stock figures stay private
    assert detail["on_sale"] is False and detail["related"]
    assert api.get("/products/secret-draft").status_code == 404
    assert api.get("/products/nope").status_code == 404


def test_reviews_need_login_and_moderation(api, catalog):
    body = {"rating": 5, "title": "Great", "body": "Really well made jacket."}
    assert api.post("/products/field-jacket/reviews", body).status_code == 401
    api.register()
    assert api.post("/products/field-jacket/reviews", {"rating": 9, "body": "x"}).status_code == 422
    created = api.post("/products/field-jacket/reviews", body)
    assert created.status_code == 201 and created.get_json()["data"]["is_verified"] is False
    assert api.post("/products/field-jacket/reviews", body).status_code == 409
    assert api.get("/products/field-jacket/reviews").get_json()["data"] == []  # pending
    Review.query.one().status = "approved"
    db.session.commit()
    listing = api.get("/products/field-jacket/reviews").get_json()
    assert listing["data"][0]["author"] == "Test S." and listing["meta"]["summary"] == {"average": 5.0, "count": 1}


def test_taxonomy_and_home_endpoints(api, catalog):
    categories = api.get("/categories").get_json()["data"]
    assert {c["slug"]: c["product_count"] for c in categories} == {"dresses": 1, "outerwear": 1}
    assert api.get("/collections/dry-season").get_json()["data"]["product_count"] == 1
    assert api.get("/collections/missing").status_code == 404
    home = api.get("/home").get_json()["data"]
    assert {p["name"] for p in home["new_arrivals"]} == {"Clay Dress", "Field Jacket"}
    assert [p["name"] for p in home["featured"]] == ["Field Jacket"]
    assert home["hero"]["headline"] and home["collections"][0]["slug"] == "dry-season"
    suggest = api.get("/search/suggest?q=cla").get_json()["data"]
    assert [p["name"] for p in suggest["products"]] == ["Clay Dress"]
    site = api.get("/site").get_json()["data"]
    assert "Lagos" in site["states"] and site["payment_provider"] == "mock"
