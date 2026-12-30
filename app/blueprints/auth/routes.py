from datetime import datetime, timedelta, timezone

from flask import current_app, request
from flask_jwt_extended import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_jwt,
    get_jwt_identity,
    jwt_required,
    set_access_cookies,
    set_refresh_cookies,
    unset_jwt_cookies,
)

from app.blueprints.auth import auth_bp
from app.extensions import db, limiter
from app.models import PasswordResetToken, RevokedToken, User
from app.services import cart as cart_service
from app.services import email
from app.utils.api import ApiError, json_body, ok
from app.utils.auth import current_user, login_required
from app.utils.common import hash_token, random_token, utcnow
from app.utils.validation import V, validate_password


def _session_response(user, status=200, message=None, refresh=True):
    """Issue cookies for `user` and adopt any guest bag they were carrying."""
    claims = {"ver": user.token_version}
    response, code = ok({"user": user.to_dict()}, status=status, message=message)
    set_access_cookies(response, create_access_token(identity=str(user.id), additional_claims=claims))
    if refresh:
        set_refresh_cookies(response, create_refresh_token(identity=str(user.id), additional_claims=claims))
    return response, code


def _adopt_guest_cart(user):
    guest = cart_service._cookie_cart()
    if guest and guest.items:
        cart_service.merge_guest_cart(user, guest)


@auth_bp.post("/register")
@limiter.limit("10 per hour")
def register():
    data = json_body()
    v = V(data)
    v.string("name", required=True, max_len=80, min_len=2)
    v.email("email")
    v.phone("phone")
    validate_password(data.get("password"), v)
    clean = v.done()

    if User.query.filter_by(email=clean["email"]).first():
        raise ApiError(409, "email_taken", "An account with this email already exists.",
                       fields={"email": "An account with this email already exists."})

    # Role is never read from the request: every self-registered account is a customer.
    user = User(name=clean["name"], email=clean["email"], phone=clean.get("phone"), role="customer")
    user.set_password(data["password"])
    user.last_login_at = utcnow()
    db.session.add(user)
    db.session.flush()
    _adopt_guest_cart(user)
    db.session.commit()
    return _session_response(user, status=201, message="Welcome to Cent Mira.")


@auth_bp.post("/login")
@limiter.limit("10 per minute; 60 per hour")
def login():
    data = json_body()
    v = V(data)
    v.email("email")
    v.string("password", required=True, max_len=128)
    clean = v.done()

    user = User.query.filter_by(email=clean["email"]).first()
    # One generic message so the response never reveals which emails are registered.
    if not user or not user.check_password(clean["password"]):
        raise ApiError(401, "invalid_credentials", "Invalid email or password.")
    if not user.is_active:
        raise ApiError(403, "account_disabled", "This account has been disabled. Please contact support.")

    user.last_login_at = utcnow()
    _adopt_guest_cart(user)
    db.session.commit()
    return _session_response(user, message="Welcome back.")


@auth_bp.post("/refresh")
@jwt_required(refresh=True)
def refresh():
    user = db.session.get(User, int(get_jwt_identity()))
    if not user or not user.is_active or get_jwt().get("ver") != user.token_version:
        raise ApiError(401, "session_invalid", "Your session is no longer valid. Please sign in again.")
    return _session_response(user, refresh=False)


def _revoke(encoded):
    try:
        payload = decode_token(encoded, allow_expired=True)
    except Exception:
        return
    expires = datetime.fromtimestamp(payload["exp"], timezone.utc).replace(tzinfo=None)
    if expires > utcnow() and not RevokedToken.query.filter_by(jti=payload["jti"]).first():
        db.session.add(RevokedToken(jti=payload["jti"], expires_at=expires))


@auth_bp.post("/logout")
def logout():
    for cookie in (current_app.config["JWT_ACCESS_COOKIE_NAME"], current_app.config["JWT_REFRESH_COOKIE_NAME"]):
        if request.cookies.get(cookie):
            _revoke(request.cookies[cookie])
    RevokedToken.query.filter(RevokedToken.expires_at < utcnow()).delete()
    db.session.commit()
    response, code = ok(None, message="Signed out.")
    unset_jwt_cookies(response)
    return response, code


@auth_bp.get("/me")
def me():
    """Returns the signed-in user, or null for guests (never a 401, so the SPA can boot quietly)."""
    user = current_user()
    return ok({"user": user.to_dict() if user else None})


@auth_bp.post("/forgot-password")
@limiter.limit("5 per hour")
def forgot_password():
    v = V(json_body())
    address = v.email("email")
    v.done()
    user = User.query.filter_by(email=address, is_active=True).first()
    if user:
        PasswordResetToken.query.filter_by(user_id=user.id, used_at=None).delete()
        token = random_token(32)
        db.session.add(
            PasswordResetToken(user_id=user.id, token_hash=hash_token(token),
                               expires_at=utcnow() + timedelta(minutes=60))
        )
        db.session.commit()
        email.send_password_reset(user, token)
    # Same answer whether or not the account exists.
    return ok(None, message="If that email has an account, a reset link is on its way.")


@auth_bp.post("/reset-password")
@limiter.limit("10 per hour")
def reset_password():
    data = json_body()
    v = V(data)
    token = v.string("token", required=True, max_len=128)
    validate_password(data.get("password"), v)
    v.done()

    row = PasswordResetToken.query.filter_by(token_hash=hash_token(token), used_at=None).first()
    if not row or row.expires_at < utcnow() or not row.user.is_active:
        raise ApiError(400, "invalid_token", "This reset link is invalid or has expired. Please request a new one.")
    row.user.set_password(data["password"])
    row.user.token_version += 1  # signs out every existing session
    row.used_at = utcnow()
    db.session.commit()
    return ok(None, message="Your password has been updated. You can sign in now.")


@auth_bp.post("/change-password")
@login_required
@limiter.limit("10 per hour")
def change_password():
    user = current_user()
    data = json_body()
    v = V(data)
    current = v.string("current_password", required=True, max_len=128)
    validate_password(data.get("new_password"), v, key="new_password")
    v.done()
    if not user.check_password(current):
        raise ApiError(422, "validation_error", "Please check the highlighted fields.",
                       fields={"current_password": "That is not your current password."})
    user.set_password(data["new_password"])
    user.token_version += 1
    db.session.commit()
    # Other devices are signed out; this one gets fresh cookies.
    return _session_response(user, message="Password updated. Other devices have been signed out.")
