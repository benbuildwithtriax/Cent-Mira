import logging
import os

from flask import Flask, g, request
from werkzeug.middleware.proxy_fix import ProxyFix

from app.config import get_config
from app.extensions import cors, db, jwt, limiter, migrate
from app.utils.api import error_response, register_error_handlers

API_PREFIX = "/api/v1"
CSRF_EXEMPT_PATHS = {f"{API_PREFIX}/payments/paystack/webhook"}


def create_app(config_name=None, overrides=None):
    config = get_config(config_name)
    if hasattr(config, "validate"):
        config.validate()

    app = Flask(__name__, static_folder=None, instance_relative_config=True)
    app.config.from_object(config)
    app.config.update(overrides or {})
    try:
        os.makedirs(app.instance_path, exist_ok=True)
    except OSError:
        pass  # read-only filesystem (serverless hosts); nothing there is needed with PostgreSQL

    logging.basicConfig(
        level=getattr(logging, app.config["LOG_LEVEL"].upper(), logging.INFO),
        format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
    )
    if app.config["TRUST_PROXY"]:
        # One reverse proxy (Vercel/Render/Railway/nginx) sets X-Forwarded-*.
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)

    db.init_app(app)
    migrate.init_app(app, db, render_as_batch=True)
    jwt.init_app(app)
    limiter.init_app(app)
    if app.config["CORS_ORIGINS"]:
        cors.init_app(app, resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}}, supports_credentials=True)

    from app import models  # noqa: F401  (registers tables with SQLAlchemy)

    register_error_handlers(app)
    _register_jwt_callbacks()
    _register_hooks(app)
    _register_blueprints(app)

    from app.cli import register_cli

    register_cli(app)
    return app


def _register_blueprints(app):
    from app.blueprints.account import account_bp
    from app.blueprints.admin import admin_bp
    from app.blueprints.auth import auth_bp
    from app.blueprints.carts import carts_bp
    from app.blueprints.content import content_bp
    from app.blueprints.orders import orders_bp
    from app.blueprints.payments import payments_bp
    from app.blueprints.products import products_bp
    from app.blueprints.web import web_bp

    for blueprint in (auth_bp, products_bp, carts_bp, orders_bp, payments_bp, account_bp, content_bp, admin_bp):
        app.register_blueprint(blueprint, url_prefix=API_PREFIX + (blueprint.url_prefix or ""))
    app.register_blueprint(web_bp)


def _register_hooks(app):
    @app.before_request
    def require_ajax_header():
        # State-changing API calls must carry a custom header. Browsers cannot add one to a
        # cross-site form post, so this blocks CSRF even for guests who hold no JWT.
        if (
            request.method in ("POST", "PUT", "PATCH", "DELETE")
            and request.path.startswith("/api/")
            and request.path not in CSRF_EXEMPT_PATHS
            and not request.headers.get("X-Requested-With")
        ):
            return error_response(400, "missing_header", "Missing X-Requested-With header.")

    @app.after_request
    def finish_response(response):
        token = g.pop("cart_cookie", None)
        if token and request.cookies.get(app.config["CART_COOKIE_NAME"]) != token:
            response.set_cookie(
                app.config["CART_COOKIE_NAME"], token, max_age=app.config["CART_COOKIE_MAX_AGE"],
                httponly=True, secure=app.config["JWT_COOKIE_SECURE"], samesite="Lax", path="/api/",
            )
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        response.headers.setdefault(
            "Content-Security-Policy",
            "default-src 'self'; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline'; "
            "font-src 'self' data:; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; "
            "base-uri 'self'; form-action 'self'; object-src 'none'",
        )
        if app.config["ENV_NAME"] == "production":
            response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        if request.path.startswith("/api/"):
            response.headers.setdefault("Cache-Control", "no-store")
        return response


def _register_jwt_callbacks():
    from app.models import RevokedToken

    @jwt.token_in_blocklist_loader
    def is_revoked(_header, payload):
        return db.session.query(RevokedToken.id).filter_by(jti=payload["jti"]).first() is not None

    @jwt.expired_token_loader
    def expired(_header, _payload):
        return error_response(401, "token_expired", "Your session has expired.")

    @jwt.invalid_token_loader
    def invalid(_reason):
        return error_response(401, "session_invalid", "Your session is no longer valid. Please sign in again.")

    @jwt.unauthorized_loader
    def missing(reason):
        if "CSRF" in reason:
            return error_response(401, "csrf_failed", "Security check failed. Refresh the page and try again.")
        return error_response(401, "auth_required", "Please sign in to continue.")

    @jwt.revoked_token_loader
    def revoked(_header, _payload):
        return error_response(401, "session_invalid", "Your session is no longer valid. Please sign in again.")
