"""Environment-driven configuration. Nothing secret lives in this file."""
import os
from datetime import timedelta
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

DEV_SECRET = "dev-only-secret-change-me-0123456789abcdef"
DEV_JWT_SECRET = "dev-only-jwt-secret-change-me-0123456789abcdef"


def _bool(name, default=False):
    value = os.getenv(name)
    return default if value is None else value.strip().lower() in ("1", "true", "yes", "on")


def _int(name, default):
    try:
        return int(os.getenv(name, default))
    except ValueError:
        return default


def _list(name):
    return [item.strip() for item in os.getenv(name, "").split(",") if item.strip()]


def _database_url():
    url = os.getenv("DATABASE_URL")
    if not url:
        return "sqlite:///" + (BASE_DIR / "instance" / "cent_mira.db").as_posix()
    # Hosting platforms hand out postgres:// URLs; SQLAlchemy needs an explicit driver.
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


def _engine_options():
    if os.getenv("VERCEL") and _database_url().startswith("postgresql"):
        # Serverless instances come and go, so a long-lived pool only leaks connections.
        # Prepared statements are off because hosted poolers (PgBouncer) do not support them.
        from sqlalchemy.pool import NullPool

        return {"poolclass": NullPool, "connect_args": {"prepare_threshold": None}}
    return {"pool_pre_ping": True}


class BaseConfig:
    ENV_NAME = "development"
    SECRET_KEY = os.getenv("SECRET_KEY", DEV_SECRET)
    SQLALCHEMY_DATABASE_URI = _database_url()
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = _engine_options()
    MAX_CONTENT_LENGTH = 8 * 1024 * 1024  # uploads are capped at 8 MB
    JSON_SORT_KEYS = False

    # --- Auth: JWTs live in httpOnly cookies, protected by double-submit CSRF tokens.
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", DEV_JWT_SECRET)
    JWT_TOKEN_LOCATION = ["cookies"]
    JWT_COOKIE_SECURE = False
    JWT_COOKIE_SAMESITE = "Lax"
    JWT_COOKIE_CSRF_PROTECT = True
    JWT_ACCESS_COOKIE_PATH = "/api/"
    JWT_REFRESH_COOKIE_PATH = "/api/v1/auth/"
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(minutes=_int("JWT_ACCESS_MINUTES", 30))
    JWT_REFRESH_TOKEN_EXPIRES = timedelta(days=_int("JWT_REFRESH_DAYS", 30))
    JWT_SESSION_COOKIE = False
    CART_COOKIE_NAME = "cm_cart"
    CART_COOKIE_MAX_AGE = 60 * 60 * 24 * 60

    # --- Cross-origin access is off unless origins are listed (the SPA is same-origin).
    CORS_ORIGINS = _list("CORS_ORIGINS")

    # --- Rate limiting
    RATELIMIT_STORAGE_URI = os.getenv("RATELIMIT_STORAGE_URI", "memory://")
    RATELIMIT_DEFAULT = os.getenv("RATELIMIT_DEFAULT", "600 per minute")
    RATELIMIT_HEADERS_ENABLED = True
    # Only for automated browser tests on a developer machine; production refuses to boot with it off.
    RATELIMIT_ENABLED = _bool("RATELIMIT_ENABLED", True)

    # --- Store
    PUBLIC_URL = os.getenv("PUBLIC_URL", "http://localhost:5173").rstrip("/")
    CURRENCY = "NGN"
    ORDER_RESERVATION_MINUTES = _int("ORDER_RESERVATION_MINUTES", 30)
    LOW_STOCK_THRESHOLD = _int("LOW_STOCK_THRESHOLD", 5)

    # --- Payments: "paystack" or "mock" (the mock gateway is refused in production).
    PAYSTACK_SECRET_KEY = os.getenv("PAYSTACK_SECRET_KEY", "")
    PAYMENT_PROVIDER = os.getenv("PAYMENT_PROVIDER") or ("paystack" if os.getenv("PAYSTACK_SECRET_KEY") else "mock")
    PAYSTACK_BASE_URL = os.getenv("PAYSTACK_BASE_URL", "https://api.paystack.co")

    # --- Media storage: "local" (disk) or "cloudinary"
    STORAGE_DRIVER = os.getenv("STORAGE_DRIVER", "local")
    UPLOAD_DIR = os.getenv("UPLOAD_DIR", str(BASE_DIR / "instance" / "uploads"))
    CLOUDINARY_URL = os.getenv("CLOUDINARY_URL", "")

    # --- Email: without SMTP settings, messages are written to the log instead.
    SMTP_HOST = os.getenv("SMTP_HOST", "")
    SMTP_PORT = _int("SMTP_PORT", 587)
    SMTP_USERNAME = os.getenv("SMTP_USERNAME", "")
    SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
    SMTP_USE_TLS = _bool("SMTP_USE_TLS", True)
    MAIL_FROM = os.getenv("MAIL_FROM", "Cent Mira <hello@centmira.example>")

    FRONTEND_DIST = os.getenv("FRONTEND_DIST", str(BASE_DIR / "frontend" / "dist"))
    TRUST_PROXY = _bool("TRUST_PROXY", False)
    LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO")


class DevelopmentConfig(BaseConfig):
    DEBUG = True


class TestingConfig(BaseConfig):
    ENV_NAME = "testing"
    TESTING = True
    SQLALCHEMY_DATABASE_URI = os.getenv("TEST_DATABASE_URL", "sqlite:///:memory:")
    if SQLALCHEMY_DATABASE_URI.startswith("postgresql://"):
        SQLALCHEMY_DATABASE_URI = "postgresql+psycopg://" + SQLALCHEMY_DATABASE_URI[len("postgresql://"):]
    RATELIMIT_ENABLED = False
    PAYMENT_PROVIDER = "mock"
    PAYSTACK_SECRET_KEY = "sk_test_unit"
    SMTP_HOST = ""
    PUBLIC_URL = "http://localhost"


class ProductionConfig(BaseConfig):
    ENV_NAME = "production"
    DEBUG = False
    JWT_COOKIE_SECURE = True
    TRUST_PROXY = _bool("TRUST_PROXY", True)
    PUBLIC_URL = os.getenv("PUBLIC_URL", "").rstrip("/")

    @classmethod
    def validate(cls):
        problems = []
        for name in ("SECRET_KEY", "JWT_SECRET_KEY"):
            value = os.getenv(name, "")
            if len(value) < 32:
                problems.append(f"{name} must be set to a random value of at least 32 characters")
        if not os.getenv("DATABASE_URL"):
            problems.append("DATABASE_URL must point at the production PostgreSQL database")
        if not cls.PUBLIC_URL.startswith("https://"):
            seen = f"it is currently {cls.PUBLIC_URL!r}" if cls.PUBLIC_URL else "it is currently empty or not set"
            problems.append(f"PUBLIC_URL must be the public https:// address of the store ({seen})")
        if not cls.RATELIMIT_ENABLED:
            problems.append("RATELIMIT_ENABLED=false is not allowed in production")
        if cls.PAYMENT_PROVIDER == "mock":
            why = ("PAYMENT_PROVIDER is set to 'mock'; delete that variable" if os.getenv("PAYMENT_PROVIDER")
                   else "PAYSTACK_SECRET_KEY is empty or not set for this environment")
            problems.append(f"The sandbox payment gateway is not allowed in production: {why}")
        if cls.PAYMENT_PROVIDER == "paystack" and not cls.PAYSTACK_SECRET_KEY:
            problems.append("PAYSTACK_SECRET_KEY is required when PAYMENT_PROVIDER=paystack")
        if cls.STORAGE_DRIVER == "cloudinary" and not cls.CLOUDINARY_URL:
            problems.append("CLOUDINARY_URL is required when STORAGE_DRIVER=cloudinary")
        if problems:
            raise RuntimeError("Invalid production configuration:\n  - " + "\n  - ".join(problems))


CONFIGS = {
    "development": DevelopmentConfig,
    "testing": TestingConfig,
    "production": ProductionConfig,
}


def get_config(name=None):
    # A deployment on Vercel is public, so it never falls back to the development settings.
    default = "production" if os.getenv("VERCEL") else "development"
    name = (name or os.getenv("APP_ENV") or os.getenv("FLASK_ENV") or default).lower()
    return CONFIGS.get(name, DevelopmentConfig)
