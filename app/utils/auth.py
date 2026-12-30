"""Authentication helpers. Roles are always read from the database, never from the client."""
from functools import wraps

from flask import request
from flask_jwt_extended import get_jwt, get_jwt_identity, verify_jwt_in_request

from app.extensions import db
from app.utils.api import ApiError


def _load_user(optional):
    from app.models import User

    # Cached per request (not on `g`, which can outlive a request when an app context is reused).
    if hasattr(request, "_cm_user"):
        return request._cm_user
    verify_jwt_in_request(optional=optional)
    identity = get_jwt_identity()
    user = None
    if identity is not None:
        user = db.session.get(User, int(identity))
        claims = get_jwt()
        if not user or not user.is_active or claims.get("ver") != user.token_version:
            if not optional:
                raise ApiError(401, "session_invalid", "Your session is no longer valid. Please sign in again.")
            user = None
    request._cm_user = user
    return user


def current_user(optional=True):
    return _load_user(optional)


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = _load_user(optional=False)
        if not user:
            raise ApiError(401, "auth_required", "Please sign in to continue.")
        return fn(*args, **kwargs)

    return wrapper


def admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = _load_user(optional=False)
        if not user:
            raise ApiError(401, "auth_required", "Please sign in to continue.")
        if user.role != "admin":
            raise ApiError(403, "forbidden", "You do not have permission to do that.")
        return fn(*args, **kwargs)

    return wrapper
