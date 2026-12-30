from dataclasses import dataclass, field


class PaymentError(Exception):
    """The gateway could not be reached or returned something unusable."""


@dataclass
class PaymentResult:
    status: str  # "success" | "failed" | "pending"
    amount: int = 0
    currency: str = "NGN"
    channel: str = None
    transaction_id: str = None
    message: str = None
    raw: dict = field(default_factory=dict)
