import io

import pytest
from PIL import Image

from app import create_app
from app.extensions import db
from app.models import Category, Collection, Coupon, Product, ProductImage, ProductVariant, ShippingMethod, User
from app.services import inventory
from app.services.settings import DEFAULTS, set_setting

API = "/api/v1"


class ApiClient:
    """Test client that behaves like the SPA: sends the AJAX header and the CSRF token."""

    def __init__(self, app):
        self.app = app
        self.client = app.test_client()

    def _headers(self, extra=None, csrf=True):
        headers = {"X-Requested-With": "XMLHttpRequest"}
        cookie = self.client.get_cookie("csrf_access_token")
        if csrf and cookie:
            headers["X-CSRF-TOKEN"] = cookie.value
        headers.update(extra or {})
        return headers

    def get(self, path, **kwargs):
        return self.client.get(API + path, **kwargs)

    def post(self, path, json=None, headers=None, csrf=True, **kwargs):
        return self.client.post(API + path, json=json if json is not None or kwargs else {},
                                headers=self._headers(headers, csrf), **kwargs)

    def put(self, path, json=None, **kwargs):
        return self.client.put(API + path, json=json or {}, headers=self._headers(), **kwargs)

    def patch(self, path, json=None):
        return self.client.patch(API + path, json=json or {}, headers=self._headers())

    def delete(self, path):
        return self.client.delete(API + path, headers=self._headers())

    def register(self, email="shopper@example.com", password="Passw0rd-123", name="Test Shopper"):
        return self.post("/auth/register", {"email": email, "password": password, "name": name})

    def login(self, email, password):
        return self.post("/auth/login", {"email": email, "password": password})

    def logout(self):
        return self.post("/auth/logout")


@pytest.fixture()
def app():
    app = create_app("testing")
    with app.app_context():
        db.drop_all()
        db.create_all()
        yield app
        db.session.remove()
        db.drop_all()


@pytest.fixture()
def api(app):
    return ApiClient(app)


@pytest.fixture()
def other(app):
    """A second, independent browser session."""
    return ApiClient(app)


def make_product(name="Field Jacket", price=5000000, stock=5, sizes=("M", "L"), colors=("Olive",), status="active",
                 category=None, collections=(), featured=False, compare=None):
    product = Product(name=name, slug=name.lower().replace(" ", "-"), price=price, status=status,
                      description=f"{name} description", category=category, collections=list(collections),
                      is_featured=featured, compare_at_price=compare)
    product.images.append(ProductImage(url="/media/seed/x-960.webp", sizes={"480": "/media/seed/x-480.webp"}))
    db.session.add(product)
    db.session.flush()
    for color in colors:
        for size in sizes:
            variant = ProductVariant(size=size, color=color, color_hex="#5A6238",
                                     sku=f"{product.id}-{color}-{size}".upper())
            product.variants.append(variant)
            db.session.flush()
            if stock:
                inventory.adjust(variant, stock, note="Opening stock", type_="initial")
    db.session.commit()
    return product


@pytest.fixture()
def catalog(app):
    outerwear = Category(name="Outerwear", slug="outerwear")
    dresses = Category(name="Dresses", slug="dresses")
    edit = Collection(name="Dry Season", slug="dry-season", is_featured=True)
    db.session.add_all([outerwear, dresses, edit])
    db.session.add_all([
        ShippingMethod(name="Lagos Standard", price=250000, states=["Lagos"], eta="1-2 days", position=1),
        ShippingMethod(name="Nationwide", price=450000, states=None, eta="3-5 days", position=2),
        Coupon(code="TEN", type="percent", value=10),
        Coupon(code="ONCE", type="fixed", value=100000, usage_limit=1),
    ])
    # Store rules the checkout tests rely on (the shipped defaults leave both offers switched off).
    set_setting("store", {**DEFAULTS["store"], "free_shipping_threshold": 15000000,
                          "pay_on_delivery_enabled": True, "pay_on_delivery_states": ["Lagos"]})
    db.session.commit()
    jacket = make_product("Field Jacket", 5000000, stock=5, category=outerwear, featured=True)
    dress = make_product("Clay Dress", 3000000, stock=2, sizes=("S",), colors=("Clay",), category=dresses,
                         collections=[edit], compare=4000000)
    draft = make_product("Secret Draft", 1000000, status="draft")
    return {"jacket": jacket, "dress": dress, "draft": draft, "outerwear": outerwear, "dresses": dresses}


@pytest.fixture()
def admin(app, api):
    user = User(email="boss@example.com", name="Boss", role="admin")
    user.set_password("Admin-Passw0rd")
    db.session.add(user)
    db.session.commit()
    client = ApiClient(app)
    assert client.login("boss@example.com", "Admin-Passw0rd").status_code == 200
    return client


ADDRESS = {
    "email": "guest@example.com", "phone": "+2348012345678", "full_name": "Guest Shopper",
    "line1": "12 Admiralty Way", "city": "Lekki", "state": "Lagos", "payment_method": "online",
}


def checkout_payload(**overrides):
    method = ShippingMethod.query.filter_by(name="Lagos Standard").first()
    return {**ADDRESS, "shipping_method_id": method.id, **overrides}


def variant_of(product, index=0):
    return ProductVariant.query.filter_by(product_id=product.id).order_by(ProductVariant.id).all()[index]


def png_bytes(size=(400, 500), fmt="PNG"):
    buffer = io.BytesIO()
    Image.new("RGB", size, "#5A6238").save(buffer, fmt)
    buffer.seek(0)
    return buffer
