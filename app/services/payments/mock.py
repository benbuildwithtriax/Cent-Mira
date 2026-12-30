"""Development-only gateway. It follows the same contract as Paystack (hosted page,
server-side verification) so the whole checkout can be exercised without credentials.
It is refused when APP_ENV=production."""
from flask import current_app

from app.services.payments.base import PaymentResult


class MockProvider:
    name = "mock"

    def initialize(self, payment, order, callback_url):
        return f"{current_app.config['PUBLIC_URL']}/pay/sandbox/{payment.reference}"

    def verify(self, payment):
        outcome = (payment.raw or {}).get("mock_outcome")
        if outcome == "success":
            return PaymentResult("success", payment.amount, payment.currency, "sandbox", f"mock-{payment.id}",
                                 "Approved (sandbox)", {"mock": True, "outcome": outcome})
        if outcome == "failed":
            return PaymentResult("failed", 0, payment.currency, "sandbox", None, "Declined (sandbox)",
                                 {"mock": True, "outcome": outcome})
        return PaymentResult("pending", raw={"mock": True})
