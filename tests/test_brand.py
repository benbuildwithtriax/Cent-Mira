"""The real Cent Mira catalogue and the brand defaults."""
from app.extensions import db
from app.models import Product
from app.seed.brand import PRODUCTS, load_brand_catalogue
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
            assert product.images and all(image.url.startswith("/brand/photos/") for image in product.images)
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
