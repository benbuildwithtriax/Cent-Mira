"""Payment orchestration. The gateway is never trusted through the browser:
an order is only marked paid after a server-side verification or a signed webhook."""
import secrets

from flask import current_app
from sqlalchemy import update

from app.extensions import db
from app.models import Payment
from app.services import orders
from app.services.payments.base import PaymentError, PaymentResult
from app.services.payments.mock import MockProvider
from app.services.payments.paystack import PaystackProvider
from app.utils.api import ApiError
from app.utils.common import utcnow

__all__ = ["PaymentError", "PaymentResult", "get_provider", "start_payment", "verify_reference", "apply_result"]


def get_provider(name=None):
    name = name or current_app.config["PAYMENT_PROVIDER"]
    if name == "paystack":
        return PaystackProvider(current_app.config["PAYSTACK_SECRET_KEY"], current_app.config["PAYSTACK_BASE_URL"])
    if name == "mock":
        if current_app.config["ENV_NAME"] == "production":
            raise RuntimeError("The mock payment gateway cannot run in production.")
        return MockProvider()
    raise RuntimeError(f"Unknown payment provider: {name}")


def start_payment(order):
    """Create a payment attempt and ask the gateway for a hosted checkout URL."""
    if not order.can_pay:
        raise ApiError(409, "not_payable", "This order cannot be paid for.")
    provider = get_provider()
    payment = Payment(
        order_id=order.id,
        provider=provider.name,
        reference=f"{order.number}-{secrets.token_hex(6)}".upper(),
        amount=order.total,
        currency=order.currency,
    )
    db.session.add(payment)
    for other in order.payments:
        if other is not payment and other.status == "initialized":
            other.status = "abandoned"
    if order.payment_status == "failed":
        order.payment_status = "pending"
    db.session.commit()

    callback = f"{current_app.config['PUBLIC_URL']}/checkout/callback"
    try:
        payment.authorization_url = provider.initialize(payment, order, callback)
    except PaymentError as exc:
        payment.status = "failed"
        payment.gateway_response = str(exc)[:255]
        db.session.commit()
        current_app.logger.error("Payment initialisation failed for %s: %s", order.number, exc)
        raise ApiError(502, "payment_unavailable",
                       "We could not reach the payment provider. Your order is saved — please try paying again.",
                       extra={"order_number": order.number, "order_token": order.access_token})
    db.session.commit()
    return payment


def verify_reference(reference):
    """Ask the gateway for the truth about a transaction and apply it."""
    payment = Payment.query.filter_by(reference=(reference or "").strip().upper()).first()
    if not payment:
        raise ApiError(404, "not_found", "We could not find that payment.")
    if payment.status != "success":
        try:
            result = get_provider(payment.provider).verify(payment)
        except PaymentError as exc:
            current_app.logger.error("Payment verification failed for %s: %s", payment.reference, exc)
            raise ApiError(502, "payment_unavailable", "We could not confirm your payment yet. Please try again shortly.")
        apply_result(payment, result)
    return payment


def apply_result(payment, result):
    """Apply a gateway result exactly once, whatever order the redirect and webhook arrive in."""
    order = payment.order
    payment.raw = {**(payment.raw or {}), "last_result": result.raw}
    payment.channel = result.channel or payment.channel
    payment.gateway_response = (result.message or "")[:255] or payment.gateway_response
    payment.provider_transaction_id = result.transaction_id or payment.provider_transaction_id

    if result.status == "success":
        if result.amount != payment.amount or (result.currency or "").upper() != payment.currency:
            payment.status = "failed"
            payment.gateway_response = "Amount or currency mismatch"
            orders.add_event(order, "payment_mismatch",
                             f"Gateway reported {result.amount} {result.currency} for {payment.reference}; "
                             f"expected {payment.amount} {payment.currency}. Not marked as paid.", public=False)
            current_app.logger.warning("Payment mismatch on %s", payment.reference)
        else:
            won = db.session.execute(
                update(Payment)
                .where(Payment.id == payment.id, Payment.status != "success")
                .values(status="success", verified_at=utcnow())
                .execution_options(synchronize_session=False)
            ).rowcount == 1
            if won:
                db.session.refresh(payment)
                orders.mark_paid(order)
    elif result.status == "failed":
        if payment.status == "initialized":
            payment.status = "failed"
            orders.mark_payment_failed(order, result.message)
    db.session.commit()
    return payment
