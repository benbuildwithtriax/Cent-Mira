"""Paystack (https://paystack.com/docs/api/transaction/). Amounts are sent in kobo."""
import hashlib
import hmac

import requests

from app.services.payments.base import PaymentError, PaymentResult

TIMEOUT = 20


class PaystackProvider:
    name = "paystack"

    def __init__(self, secret_key, base_url="https://api.paystack.co"):
        if not secret_key:
            raise PaymentError("PAYSTACK_SECRET_KEY is not configured.")
        self.secret_key = secret_key
        self.base_url = base_url.rstrip("/")

    def _request(self, method, path, **kwargs):
        try:
            response = requests.request(
                method, self.base_url + path, timeout=TIMEOUT,
                headers={"Authorization": f"Bearer {self.secret_key}", "Content-Type": "application/json"},
                **kwargs,
            )
            body = response.json()
        except (requests.RequestException, ValueError) as exc:
            raise PaymentError(f"Paystack request failed: {exc}") from exc
        if response.status_code >= 400 or not body.get("status"):
            raise PaymentError(body.get("message") or f"Paystack returned HTTP {response.status_code}")
        return body.get("data") or {}

    def initialize(self, payment, order, callback_url):
        data = self._request("POST", "/transaction/initialize", json={
            "email": order.email,
            "amount": payment.amount,
            "currency": payment.currency,
            "reference": payment.reference,
            "callback_url": callback_url,
            "metadata": {"order_number": order.number},
        })
        url = data.get("authorization_url")
        if not url:
            raise PaymentError("Paystack did not return an authorization URL.")
        return url

    def verify(self, payment):
        return self.result_from_transaction(self._request("GET", f"/transaction/verify/{payment.reference}"))

    @staticmethod
    def result_from_transaction(data):
        gateway_status = (data.get("status") or "").lower()
        if gateway_status == "success":
            status = "success"
        elif gateway_status in ("failed", "abandoned", "reversed"):
            status = "failed"
        else:
            status = "pending"
        return PaymentResult(
            status=status,
            amount=int(data.get("amount") or 0),
            currency=data.get("currency") or "NGN",
            channel=data.get("channel"),
            transaction_id=str(data.get("id")) if data.get("id") else None,
            message=data.get("gateway_response"),
            raw={k: data.get(k) for k in ("id", "status", "reference", "amount", "currency", "channel",
                                          "gateway_response", "paid_at")},
        )

    def valid_signature(self, raw_body, signature):
        expected = hmac.new(self.secret_key.encode(), raw_body, hashlib.sha512).hexdigest()
        return bool(signature) and hmac.compare_digest(expected, signature)
