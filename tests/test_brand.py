"""The real Cent Mira catalogue and the brand defaults."""
from app.extensions import db
from app.models import Product
from app.models import ProductImage
from app.seed.brand import PRODUCTS, add_new_brand_photos, load_brand_catalogue
from app.services.settings import DEFAULTS


def test_brand_catalogue_states_only_what_the_brand_published(app):
    with app.app_context():
        list(load_brand_catalogue())
        products = Product.query.order_by(Product.price.desc()).all()
        assert [(p.name, p.price) for p in products] == [
            ("Look 01 — Black Tee", 3902300),
            ("Look 02 — Ash Signature Singlet", 2556600),
        ]
        for product in products:
            # Sizes and stock are for the owner to enter; none are made up.
            assert product.variants == []
            assert product.status == "active"
            assert product.images and all(image.url.startswith("/brand/") for image in product.images)
            assert product.card_dict()["in_stock"] is False


def test_brand_catalogue_is_safe_to_run_again(app):
    with app.app_context():
        list(load_brand_catalogue())
        product = Product.query.first()
        product.price = 100
        db.session.commit()
        list(load_brand_catalogue())
        assert Product.query.count() == len(PRODUCTS)
        assert db.session.get(Product, product.id).price == 100  # existing rows are left alone

        db.session.delete(product)
        db.session.commit()
        lines = list(load_brand_catalogue(once=True))
        assert Product.query.count() == len(PRODUCTS) - 1  # a removed piece is not brought back
        assert "loaded before" in lines[0]


def test_brand_photographs_point_at_files_that_exist():
    from pathlib import Path

    public = Path(__file__).resolve().parents[1] / "frontend" / "public"
    for spec in PRODUCTS:
        for image in spec["images"]:
            for url in {image["url"], *image["sizes"].values()}:
                assert (public / url.lstrip("/")).is_file(), url


def test_newer_photographs_reach_a_store_that_was_loaded_earlier(app):
    with app.app_context():
        list(load_brand_catalogue())
        tee = Product.query.filter_by(slug="look-01-black-tee").one()
        # A store loaded before the newer photographs existed: the tee has only its first two.
        newest = max(tee.images, key=lambda image: image.position)
        db.session.delete(newest)
        tee.images[0].alt = "Edited by the owner"
        db.session.commit()
        assert len(tee.images) == 2

        list(add_new_brand_photos(once=True))
        tee = Product.query.filter_by(slug="look-01-black-tee").one()
        assert [image.position for image in tee.images] == [0, 1, 2]
        assert tee.images[0].alt == "Edited by the owner"  # existing photographs are left alone
        assert tee.images[2].url.startswith("/brand/library/studio/tee-held-back-print")

        # The owner removes it in the admin; a later deploy must not put it back.
        db.session.delete(tee.images[2])
        db.session.commit()
        lines = list(add_new_brand_photos(once=True))
        assert "added before" in lines[0]
        assert ProductImage.query.filter_by(product_id=tee.id).count() == 2


def test_defaults_are_nationwide_and_claim_nothing_unverified():
    store = DEFAULTS["store"]
    assert "Lagos" not in str(DEFAULTS)
    assert store["free_shipping_threshold"] == 0
    assert store["pay_on_delivery_enabled"] is False
    assert DEFAULTS["hero"]["headline"] == "Wear your story. *Live your freedom.*"


def test_home_page_metadata_is_nationwide(app):
    html = app.test_client().get("/").get_data(as_text=True)
    assert "Wear your story. Live your freedom." in html
    assert "Lagos" not in html
    assert "/brand/og-image.jpg" in html


SHELL = '<html><head><!--seo--><title>x</title><!--/seo--></head><body><div id="root"></div></body></html>'


def _shell(app, tmp_path):
    (tmp_path / "index.html").write_text(SHELL)
    app.config["FRONTEND_DIST"] = str(tmp_path)
    return app.test_client()


def test_pages_arrive_with_their_content_and_structured_data(app, tmp_path):
    with app.app_context():
        list(load_brand_catalogue())
    client = _shell(app, tmp_path)

    home = client.get("/").get_data(as_text=True)
    assert "<title>Cent Mira | Contemporary Nigerian Fashion</title>" in home
    assert "<h1>Wear your story. Live your freedom.</h1>" in home
    assert 'href="/products/look-01-black-tee"' in home and "₦39,023" in home
    assert '"@type": "WebSite"' in home and '"areaServed"' in home

    product = client.get("/products/look-02-ash-signature-singlet").get_data(as_text=True)
    assert "<h1>Look 02 — Ash Signature Singlet</h1>" in product
    assert "₦25,566" in product and "Coming soon" in product
    assert '"@type": "BreadcrumbList"' in product and "OutOfStock" in product
    assert 'href="/collections/free-lifestyle"' in product

    assert "<h1>Tees</h1>" in client.get("/shop/tees").get_data(as_text=True)
    assert "Look 01" in client.get("/collections/free-lifestyle").get_data(as_text=True)
    assert "/help</loc>" in client.get("/sitemap.xml").get_data(as_text=True)

    # Private and unknown pages carry no pre-rendered content.
    assert '<div id="root"></div>' in client.get("/checkout").get_data(as_text=True)
    missing = client.get("/products/nope")
    assert missing.status_code == 404 and '<div id="root"></div>' in missing.get_data(as_text=True)


def test_placeholder_contact_details_never_reach_customers(app, tmp_path):
    from app.services.settings import get_setting, set_setting

    with app.app_context():
        store = get_setting("store")
        store.update(support_email="hello@centmira.example", support_phone="+234 800 000 0000",
                     instagram="https://instagram.com/")
        set_setting("store", store)
        db.session.commit()
    client = _shell(app, tmp_path)
    public = client.get("/api/v1/site").get_json()["data"]["store"]
    assert (public["support_email"], public["support_phone"], public["instagram"]) == ("", "", "")
    assert "centmira.example" not in client.get("/").get_data(as_text=True)

    with app.app_context():
        store = get_setting("store")
        store.update(support_email="care@centmira.com", support_phone="+234 803 555 0142",
                     instagram="https://instagram.com/centmira")
        set_setting("store", store)
        db.session.commit()
    public = client.get("/api/v1/site").get_json()["data"]["store"]
    assert public["support_email"] == "care@centmira.com" and public["support_phone"] == "+234 803 555 0142"
    assert public["instagram"] == "https://instagram.com/centmira"
