from flask import Blueprint

content_bp = Blueprint("content", __name__)

from app.blueprints.content import routes  # noqa: E402,F401
