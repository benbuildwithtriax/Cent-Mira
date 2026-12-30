"""Payment verification and gateway webhooks."""
from flask import current_app, request

from app.blueprints.payments import payments_bp
from app.extensions import db, limiter
from app.models import Payment
from app.services import payments
from app.services.payments.paystack import PaystackProvider
from app.utils.api import ApiError, json_body, ok
from app.utils.validation import V


def _payment_view(payment):
    order = payment.order
    return {
        "payment_status": payment.status,
        "order": {"number": order.number, "status": order.status, "payment_status": order.payment_status,
                  "total": order.total, "token": order.access_token},
    }


@payments_bp.post("/payments/verify")
@limiter.limit("60 per hour")
def verify():
    """Called when the shopper returns from the gateway. The result comes from the gateway's
    API, never from anything the browser claims."""
    v = V(json_body())
    reference = v.string("reference", required=True, max_len=64)
    v.done()
    return ok(_payment_view(payments.verify_reference(reference)))


@payments_bp.post("/payments/paystack/webhook")
@limiter.exempt
def paystack_webhook():
    secret = current_app.config["PAYSTACK_SECRET_KEY"]
    if not secret:
        raise ApiError(404, "not_found", "Not found.")
    provider = PaystackProvider(secret, current_app.config["PAYSTACK_BASE_URL"])
    raw = request.get_data()
    if not provider.valid_signature(raw, request.headers.get("X-Paystack-Signature", "")):
        current_app.logger.warning("Rejected Paystack webhook with a bad signature")
        raise ApiError(401, "invalid_signature", "Invalid signature.")

    event = request.get_json(silent=True) or {}
    data = event.get("data") or {}
    if event.get("event") == "charge.success" and data.get("reference"):
        payment = Payment.query.filter_by(reference=str(data["reference"]).upper(), provider="paystack").first()
        if payment:
            payments.apply_result(payment, provider.result_from_transaction(data))
        else:
            current_app.logger.warning("Paystack webhook for unknown reference %s", data.get("reference"))
    # Always acknowledge a correctly signed event so Paystack stops retrying.
    return ok({"received": True})


def _mock_payment(reference):
    if current_app.config["PAYMENT_PROVIDER"] != "mock" or current_app.config["ENV_NAME"] == "production":
        raise ApiError(404, "not_found", "Not found.")
    payment = Payment.query.filter_by(reference=reference.upper(), provider="mock").first()
    if not payment:
        raise ApiError(404, "not_found", "We could not find that payment.")
    return payment


@payments_bp.get("/payments/sandbox/<reference>")
def sandbox_info(reference):
    payment = _mock_payment(reference)
    return ok({"reference": payment.reference, "amount": payment.amount, "currency": payment.currency,
               "status": payment.status, "order_number": payment.order.number, "email": payment.order.email})


@payments_bp.post("/payments/sandbox/<reference>")
def sandbox_complete(reference):
    """Development gateway only: record the simulated outcome, as a real gateway would on its side."""
    payment = _mock_payment(reference)
    v = V(json_body())
    outcome = v.string("outcome", required=True, choices=["success", "failed"])
    v.done()
    if payment.status in ("initialized", "abandoned"):  # a real gateway can also settle late
        payment.raw = {**(payment.raw or {}), "mock_outcome": outcome}
        db.session.commit()
    return ok({"reference": payment.reference})
