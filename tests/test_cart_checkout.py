import hashlib
import hmac
import json
from datetime import timedelta

from app.extensions import db
from app.models import Coupon, InventoryTransaction, Order, Payment, Product, ProductVariant
from app.services import orders as order_service
from app.services import payments
from app.services.payments.base import PaymentError, PaymentResult
from app.services.payments.paystack import PaystackProvider
from app.utils.common import utcnow
from tests.conftest import checkout_payload, variant_of


def add(api, variant, quantity=1):
    return api.post("/cart/items", {"variant_id": variant.id, "quantity": quantity})


def place(api, **overrides):
    return api.post("/checkout", checkout_payload(**overrides))


def pay(api, reference, outcome="success"):
    assert api.post(f"/payments/sandbox/{reference}", {"outcome": outcome}).status_code == 200
    return api.post("/payments/verify", {"reference": reference})


def stock(variant):
    db.session.expire_all()
    fresh = db.session.get(ProductVariant, variant.id)
    return fresh.stock_on_hand, fresh.stock_reserved


# ------------------------------------------------------------------ cart
def test_guest_cart_add_update_remove(api, catalog):
    jacket = variant_of(catalog["jacket"])
    added = add(api, jacket, 2)
    assert added.status_code == 201
    cart = added.get_json()["data"]
    assert cart["item_count"] == 2 and cart["subtotal"] == 10000000
    assert cart["items"][0]["size"] == "M" and cart["items"][0]["color"] == "Olive"
    assert api.client.get_cookie("cm_cart", path="/api/") is not None

    item_id = cart["items"][0]["id"]
    assert api.patch(f"/cart/items/{item_id}", {"quantity": 3}).get_json()["data"]["item_count"] == 3
    too_many = api.patch(f"/cart/items/{item_id}", {"quantity": 6})
    assert too_many.status_code == 409 and too_many.get_json()["error"]["code"] == "insufficient_stock"
    assert api.delete(f"/cart/items/{item_id}").get_json()["data"]["items"] == []


def test_cart_rejects_unavailable_items(api, catalog):
    assert add(api, variant_of(catalog["draft"])).status_code == 404
    assert api.post("/cart/items", {"variant_id": 99999}).status_code == 404
    assert add(api, variant_of(catalog["dress"]), 3).status_code == 409
    assert api.post("/cart/items", {"variant_id": "abc"}).status_code == 422


def test_carts_are_isolated_between_visitors(api, other, catalog):
    add(api, variant_of(catalog["jacket"]))
    assert other.get("/cart").get_json()["data"]["items"] == []
    item_id = api.get("/cart").get_json()["data"]["items"][0]["id"]
    assert other.delete(f"/cart/items/{item_id}").status_code == 404


def test_guest_cart_merges_into_account_and_persists(api, other, catalog):
    api.register()
    add(api, variant_of(catalog["jacket"]), 1)
    api.logout()
    assert api.get("/cart").get_json()["data"]["items"] == []  # signed out: the bag stays with the account

    add(api, variant_of(catalog["jacket"]), 1)
    add(api, variant_of(catalog["dress"]), 1)
    api.login("shopper@example.com", "Passw0rd-123")
    cart = api.get("/cart").get_json()["data"]
    assert {(i["name"], i["quantity"]) for i in cart["items"]} == {("Field Jacket", 2), ("Clay Dress", 1)}

    other.login("shopper@example.com", "Passw0rd-123")  # another device sees the same bag
    assert other.get("/cart").get_json()["data"]["item_count"] == 3


def test_coupons_and_shipping_totals(api, catalog):
    add(api, variant_of(catalog["jacket"]))
    assert api.post("/cart/coupon", {"code": "nope"}).status_code == 422
    applied = api.post("/cart/coupon", {"code": "ten"}).get_json()["data"]
    assert applied["coupon"]["code"] == "TEN" and applied["discount_total"] == 500000
    assert applied["shipping_total"] is None and applied["total"] == 4500000

    methods = api.get("/shipping-methods?state=Kano").get_json()["data"]
    assert [m["name"] for m in methods["methods"]] == ["Nationwide"] and methods["pay_on_delivery"] is False
    lagos = api.get("/shipping-methods?state=Lagos").get_json()["data"]
    assert len(lagos["methods"]) == 2 and lagos["pay_on_delivery"] is True

    priced = api.get(f"/cart?state=Lagos&shipping_method_id={lagos['methods'][0]['id']}").get_json()["data"]
    assert priced["shipping_total"] == 250000 and priced["total"] == 4750000
    assert api.delete("/cart/coupon").get_json()["data"]["discount_total"] == 0


def test_free_shipping_over_threshold(api, catalog):
    add(api, variant_of(catalog["jacket"]), 3)  # 150,000 NGN reaches the default threshold
    method = api.get("/shipping-methods?state=Lagos").get_json()["data"]["methods"][0]
    cart = api.get(f"/cart?state=Lagos&shipping_method_id={method['id']}").get_json()["data"]
    assert cart["shipping_total"] == 0 and cart["free_shipping_remaining"] == 0


# ------------------------------------------------------------------ checkout
def test_checkout_validates_input(api, catalog):
    assert place(api).get_json()["error"]["code"] == "cart_empty"
    add(api, variant_of(catalog["jacket"]))
    bad = place(api, email="nope", state="Atlantis", phone="x")
    assert bad.status_code == 422
    assert set(bad.get_json()["error"]["fields"]) >= {"email", "state", "phone"}
    wrong_zone = place(api, state="Kano")  # Lagos-only delivery option
    assert "shipping_method_id" in wrong_zone.get_json()["error"]["fields"]


def test_checkout_reserves_stock_then_payment_commits_it(api, catalog):
    variant = variant_of(catalog["jacket"])
    add(api, variant, 2)
    response = place(api)
    assert response.status_code == 201
    body = response.get_json()["data"]
    order = body["order"]
    assert order["status"] == "pending" and order["payment_status"] == "pending"
    assert order["total"] == 10000000 + 250000 and order["items"][0]["quantity"] == 2
    assert body["payment"]["authorization_url"].endswith(body["payment"]["reference"])
    assert stock(variant) == (5, 2)                                   # reserved, not yet sold
    assert api.get("/cart").get_json()["data"]["items"] == []         # bag emptied
    assert api.get("/products/field-jacket").get_json()["data"]["variants"][0]["available"] == 3

    verified = pay(api, body["payment"]["reference"]).get_json()["data"]
    assert verified["payment_status"] == "success"
    assert verified["order"]["status"] == "confirmed" and verified["order"]["payment_status"] == "paid"
    assert stock(variant) == (3, 0)                                   # sold
    assert db.session.get(Product, catalog["jacket"].id).sold_count == 2
    types = [t.type for t in InventoryTransaction.query.filter_by(variant_id=variant.id).order_by(InventoryTransaction.id)]
    assert types == ["initial", "reserve", "sale"]


def test_payment_verification_is_idempotent(api, catalog):
    variant = variant_of(catalog["jacket"])
    add(api, variant)
    reference = place(api).get_json()["data"]["payment"]["reference"]
    for _ in range(3):
        assert pay(api, reference).get_json()["data"]["order"]["payment_status"] == "paid"
    assert stock(variant) == (4, 0)
    assert InventoryTransaction.query.filter_by(variant_id=variant.id, type="sale").count() == 1
    order = Order.query.one()
    assert [e.type for e in order.events].count("paid") == 1


def test_frontend_cannot_fake_a_successful_payment(api, catalog):
    add(api, variant_of(catalog["jacket"]))
    reference = place(api).get_json()["data"]["payment"]["reference"]
    # Verifying without the gateway having approved anything changes nothing.
    result = api.post("/payments/verify", {"reference": reference}).get_json()["data"]
    assert result["payment_status"] == "initialized" and result["order"]["payment_status"] == "pending"
    assert api.post("/payments/verify", {"reference": "MADE-UP"}).status_code == 404


def test_failed_payment_can_be_retried(api, catalog):
    variant = variant_of(catalog["jacket"])
    add(api, variant)
    data = place(api).get_json()["data"]
    number, token = data["order"]["number"], data["order_token"]
    failed = pay(api, data["payment"]["reference"], "failed").get_json()["data"]
    assert failed["payment_status"] == "failed" and failed["order"]["payment_status"] == "failed"
    assert stock(variant) == (5, 1)  # still held for the retry

    retry = api.post(f"/orders/{number}/pay", {"token": token})
    assert retry.status_code == 200
    assert pay(api, retry.get_json()["data"]["reference"]).get_json()["data"]["order"]["payment_status"] == "paid"
    assert stock(variant) == (4, 0)
    assert api.post(f"/orders/{number}/pay", {"token": token}).status_code == 409  # already paid


def test_amount_mismatch_is_never_marked_paid(api, catalog, monkeypatch):
    add(api, variant_of(catalog["jacket"]))
    reference = place(api).get_json()["data"]["payment"]["reference"]
    monkeypatch.setattr("app.services.payments.mock.MockProvider.verify",
                        lambda self, payment: PaymentResult("success", amount=100, currency="NGN"))
    result = api.post("/payments/verify", {"reference": reference}).get_json()["data"]
    assert result["payment_status"] == "failed" and result["order"]["payment_status"] == "pending"


def test_overselling_is_impossible(api, other, catalog):
    variant = variant_of(catalog["dress"])  # 2 in stock
    add(api, variant, 2)
    add(other, variant, 2)
    assert place(api).status_code == 201
    second = place(other, email="second@example.com")
    assert second.status_code == 409 and second.get_json()["error"]["code"] == "stock_changed"
    assert stock(variant) == (2, 2)
    assert Order.query.count() == 1
    assert other.get("/cart").get_json()["data"]["has_issues"] is True


def test_pay_on_delivery_confirms_immediately(api, catalog):
    variant = variant_of(catalog["jacket"])
    add(api, variant)
    data = place(api, payment_method="pay_on_delivery").get_json()["data"]
    assert data["payment"] is None
    assert data["order"]["status"] == "confirmed" and data["order"]["payment_status"] == "pending"
    assert stock(variant) == (4, 0)
    add(api, variant)
    assert place(api, payment_method="pay_on_delivery", state="Kano",
                 shipping_method_id=2).status_code == 422  # only offered in Lagos


def test_checkout_is_idempotent_with_a_key(api, catalog):
    add(api, variant_of(catalog["jacket"]))
    first = place(api, idempotency_key="abc-123")
    again = place(api, idempotency_key="abc-123")
    assert first.status_code == 201 and again.status_code == 200
    assert first.get_json()["data"]["order"]["number"] == again.get_json()["data"]["order"]["number"]
    assert Order.query.count() == 1


def test_coupon_usage_limit_is_claimed_and_released(api, other, catalog):
    for client, email in ((api, "a@example.com"), (other, "b@example.com")):
        add(client, variant_of(catalog["jacket"]))
        assert client.post("/cart/coupon", {"code": "ONCE"}).status_code == 200
    first = place(api, email="a@example.com").get_json()["data"]
    assert first["order"]["discount_total"] == 100000
    assert place(other, email="b@example.com").status_code == 409  # limit of one already claimed
    api.post(f"/orders/{first['order']['number']}/cancel", {"token": first["order_token"]})
    db.session.expire_all()
    assert Coupon.query.filter_by(code="ONCE").one().used_count == 0  # released on cancellation


def test_unpaid_orders_expire_and_release_stock(api, catalog):
    variant = variant_of(catalog["jacket"])
    add(api, variant, 2)
    data = place(api).get_json()["data"]
    order = Order.query.one()
    order.reserved_until = utcnow() - timedelta(minutes=1)
    db.session.commit()
    assert order_service.expire_stale_orders() == 1
    assert stock(variant) == (5, 0)
    db.session.refresh(order)
    assert order.status == "cancelled" and order.stock_state == "released"

    # Money that arrives late still gets the customer their items when stock allows.
    paid = pay(api, data["payment"]["reference"]).get_json()["data"]
    assert paid["order"]["status"] == "confirmed" and paid["order"]["payment_status"] == "paid"
    assert stock(variant) == (3, 0)


def test_late_payment_without_stock_flags_a_refund(api, other, catalog):
    variant = variant_of(catalog["dress"])
    add(api, variant, 2)
    data = place(api).get_json()["data"]
    order = Order.query.one()
    order.reserved_until = utcnow() - timedelta(minutes=1)
    db.session.commit()
    order_service.expire_stale_orders()
    add(other, variant, 2)
    assert place(other, payment_method="pay_on_delivery").status_code == 201  # someone else buys them
    late = pay(api, data["payment"]["reference"]).get_json()["data"]
    assert late["order"]["status"] == "cancelled" and late["order"]["payment_status"] == "refund_pending"
    assert stock(variant) == (0, 0)


def test_customer_cancellation_restores_stock(api, catalog):
    variant = variant_of(catalog["jacket"])
    add(api, variant)
    data = place(api).get_json()["data"]
    number, token = data["order"]["number"], data["order_token"]
    pay(api, data["payment"]["reference"])
    assert stock(variant) == (4, 0)
    cancelled = api.post(f"/orders/{number}/cancel", {"token": token}).get_json()["data"]
    assert cancelled["status"] == "cancelled" and cancelled["payment_status"] == "refund_pending"
    assert stock(variant) == (5, 0)
    assert api.post(f"/orders/{number}/cancel", {"token": token}).status_code == 409


def test_order_access_requires_owner_or_token(api, other, catalog):
    add(api, variant_of(catalog["jacket"]))
    data = place(api).get_json()["data"]
    number, token = data["order"]["number"], data["order_token"]
    assert other.get(f"/orders/{number}").status_code == 404
    assert other.get(f"/orders/{number}?token=wrong").status_code == 404
    assert other.get(f"/orders/{number}?token={token}").status_code == 200
    assert other.post("/orders/track", {"number": number, "email": "wrong@example.com"}).status_code == 404
    tracked = other.post("/orders/track", {"number": number.lower(), "email": "guest@example.com"})
    assert tracked.get_json()["data"]["token"] == token


# ------------------------------------------------------------------ Paystack
class FakeResponse:
    def __init__(self, status_code, body):
        self.status_code, self._body = status_code, body

    def json(self):
        return self._body


def test_paystack_provider_initialises_and_verifies(app, catalog, monkeypatch):
    calls = []

    def fake_request(method, url, **kwargs):
        calls.append((method, url, kwargs))
        if url.endswith("/transaction/initialize"):
            return FakeResponse(200, {"status": True, "data": {"authorization_url": "https://checkout.paystack.com/x"}})
        return FakeResponse(200, {"status": True, "data": {"status": "success", "amount": 5250000, "currency": "NGN",
                                                           "channel": "card", "id": 77, "gateway_response": "Successful"}})

    monkeypatch.setattr("app.services.payments.paystack.requests.request", fake_request)
    provider = PaystackProvider("sk_test_abc")
    order = type("O", (), {"email": "a@example.com", "number": "CM-TEST"})()
    payment = type("P", (), {"amount": 5250000, "currency": "NGN", "reference": "CM-TEST-REF"})()
    assert provider.initialize(payment, order, "https://shop.test/checkout/callback").startswith("https://checkout")
    method, url, kwargs = calls[0]
    assert kwargs["headers"]["Authorization"] == "Bearer sk_test_abc"
    assert kwargs["json"]["amount"] == 5250000 and kwargs["json"]["reference"] == "CM-TEST-REF"
    result = provider.verify(payment)
    assert (result.status, result.amount, result.channel, result.transaction_id) == ("success", 5250000, "card", "77")

    monkeypatch.setattr("app.services.payments.paystack.requests.request",
                        lambda *a, **k: FakeResponse(401, {"status": False, "message": "Invalid key"}))
    try:
        provider.verify(payment)
        raise AssertionError("expected PaymentError")
    except PaymentError as exc:
        assert "Invalid key" in str(exc)


def _paystack_order(api, catalog):
    add(api, variant_of(catalog["jacket"]))
    place(api)
    payment = Payment.query.one()
    payment.provider = "paystack"
    db.session.commit()
    return payment


def _webhook(api, payload, secret="sk_test_unit"):
    raw = json.dumps(payload).encode()
    signature = hmac.new(secret.encode(), raw, hashlib.sha512).hexdigest()
    return api.client.post("/api/v1/payments/paystack/webhook", data=raw,
                           headers={"Content-Type": "application/json", "X-Paystack-Signature": signature})


def test_paystack_webhook_marks_order_paid_once(api, catalog):
    payment = _paystack_order(api, catalog)
    event = {"event": "charge.success", "data": {"reference": payment.reference, "status": "success",
                                                  "amount": payment.amount, "currency": "NGN", "channel": "card", "id": 1}}
    assert _webhook(api, event).status_code == 200
    assert _webhook(api, event).status_code == 200  # Paystack retries are harmless
    order = Order.query.one()
    assert order.payment_status == "paid" and order.status == "confirmed"
    assert InventoryTransaction.query.filter_by(type="sale").count() == 1


def test_paystack_webhook_rejects_bad_signatures_and_amounts(api, catalog):
    payment = _paystack_order(api, catalog)
    event = {"event": "charge.success", "data": {"reference": payment.reference, "status": "success",
                                                  "amount": payment.amount, "currency": "NGN"}}
    assert _webhook(api, event, secret="wrong").status_code == 401
    assert Order.query.one().payment_status == "pending"
    event["data"]["amount"] = 1
    assert _webhook(api, event).status_code == 200
    db.session.expire_all()
    assert Order.query.one().payment_status == "pending"
    assert Payment.query.one().gateway_response == "Amount or currency mismatch"


def test_gateway_outage_keeps_the_order_payable(api, catalog, monkeypatch):
    def boom(self, payment, order, callback):
        raise PaymentError("timeout")

    monkeypatch.setattr("app.services.payments.mock.MockProvider.initialize", boom)
    add(api, variant_of(catalog["jacket"]))
    response = place(api)
    assert response.status_code == 502 and response.get_json()["error"]["code"] == "payment_unavailable"
    order = Order.query.one()
    assert order.status == "pending" and order.can_pay
    assert response.get_json()["error"]["order_number"] == order.number
