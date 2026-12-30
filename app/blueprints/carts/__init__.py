from flask import Blueprint

carts_bp = Blueprint("carts", __name__)

from app.blueprints.carts import routes  # noqa: E402,F401
