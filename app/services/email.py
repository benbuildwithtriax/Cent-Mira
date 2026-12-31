"""Transactional email. With no SMTP settings the message is logged instead of sent."""
import smtplib
from email.message import EmailMessage

from flask import current_app


def send_email(to, subject, body):
    config = current_app.config
    if config.get("MAIL_SUPPRESS"):
        return False
    if not config.get("SMTP_HOST"):
        current_app.logger.info("EMAIL (not sent, SMTP not configured) to=%s subject=%s\n%s", to, subject, body)
        return False
    message = EmailMessage()
    message["From"] = config["MAIL_FROM"]
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)
    try:
        with smtplib.SMTP(config["SMTP_HOST"], config["SMTP_PORT"], timeout=15) as smtp:
            if config["SMTP_USE_TLS"]:
                smtp.starttls()
            if config["SMTP_USERNAME"]:
                smtp.login(config["SMTP_USERNAME"], config["SMTP_PASSWORD"])
            smtp.send_message(message)
        return True
    except Exception:  # email must never break checkout or auth flows
        current_app.logger.exception("Failed to send email to %s", to)
        return False


def naira(kobo):
    return f"₦{kobo / 100:,.2f}".replace(".00", "")


def order_url(order):
    return f"{current_app.config['PUBLIC_URL']}/orders/{order.number}?token={order.access_token}"


def send_order_confirmation(order):
    lines = "\n".join(
        f"  {item.quantity} x {item.product_name} ({item.color} / {item.size}) — {naira(item.line_total)}"
        for item in order.items
    )
    paid = "Payment received." if order.payment_status == "paid" else "Payment is due on delivery."
    body = (
        f"Hi {order.customer_name},\n\nThank you. Order {order.number} is confirmed. {paid}\n\n{lines}\n\n"
        f"Subtotal: {naira(order.subtotal)}\nDiscount: -{naira(order.discount_total)}\n"
        f"Delivery ({order.shipping_method_name}): {naira(order.shipping_total)}\nTotal: {naira(order.total)}\n\n"
        f"Track your order: {order_url(order)}\n\nCent Mira\nWear your story. Live your freedom."
    )
    send_email(order.email, f"Your Cent Mira order {order.number}", body)


def send_order_update(order, headline):
    body = f"Hi {order.customer_name},\n\n{headline}\n\nFollow your order: {order_url(order)}\n\nCent Mira\nWear your story. Live your freedom."
    send_email(order.email, f"Update on your Cent Mira order {order.number}", body)


def send_password_reset(user, token):
    link = f"{current_app.config['PUBLIC_URL']}/reset-password?token={token}"
    body = (
        f"Hi {user.name},\n\nUse the link below to choose a new password. It expires in 60 minutes and can be "
        f"used once.\n\n{link}\n\nIf you did not ask for this, you can ignore this email.\n\nCent Mira\nWear your story. Live your freedom."
    )
    send_email(user.email, "Reset your Cent Mira password", body)
