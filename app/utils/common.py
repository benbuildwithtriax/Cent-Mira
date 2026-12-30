"""Small shared helpers: time, slugs, tokens."""
import hashlib
import re
import secrets
import unicodedata
from datetime import datetime, timezone


def utcnow():
    """Naive UTC timestamp. Stored naive so SQLite and PostgreSQL behave identically."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def iso(value):
    return value.isoformat(timespec="seconds") + "Z" if value else None


def slugify(text):
    text = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode()
    text = re.sub(r"[^a-zA-Z0-9]+", "-", text).strip("-").lower()
    return text or "item"


def unique_slug(model, base, exclude_id=None):
    """Return `base` or `base-2`, `base-3`... so that the slug is unique for `model`."""
    slug, n = base, 1
    while True:
        query = model.query.filter_by(slug=slug)
        if exclude_id is not None:
            query = query.filter(model.id != exclude_id)
        if not query.first():
            return slug
        n += 1
        slug = f"{base}-{n}"


def random_token(nbytes=32):
    return secrets.token_urlsafe(nbytes)


def hash_token(token):
    return hashlib.sha256(token.encode()).hexdigest()
