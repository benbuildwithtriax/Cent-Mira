"""Back office API. Every route is guarded server-side by `admin_required`, which reads the
role from the database on each request — nothing the browser sends can grant access."""
from flask import Blueprint

from app.utils.auth import _load_user
from app.utils.api import ApiError

admin_bp = Blueprint("admin", __name__, url_prefix="/admin")


@admin_bp.before_request
def guard():
    user = _load_user(optional=False)
    if not user:
        raise ApiError(401, "auth_required", "Please sign in to continue.")
    if user.role != "admin":
        raise ApiError(403, "forbidden", "You do not have permission to do that.")


from app.blueprints.admin import catalog, dashboard, operations, store  # noqa: E402,F401
