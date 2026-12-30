"""Image uploads.

Every upload is decoded with Pillow and re-encoded to WebP at a few widths. Re-encoding
is the validation: anything that is not a real image fails to decode, and metadata or
embedded payloads are dropped. File names are random; the client's name is never used.
"""
import hashlib
import io
import time
import uuid
from pathlib import Path
from urllib.parse import urlparse

import requests
from flask import current_app
from PIL import Image, ImageOps, UnidentifiedImageError

from app.utils.api import ApiError

WIDTHS = (480, 960, 1600)
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_PIXELS = 40_000_000
Image.MAX_IMAGE_PIXELS = MAX_PIXELS


def _load(file_storage):
    data = file_storage.read()
    if not data:
        raise ApiError(422, "invalid_image", "The uploaded file is empty.")
    try:
        probe = Image.open(io.BytesIO(data))
        probe.verify()
        image = Image.open(io.BytesIO(data))
        if image.format not in ALLOWED_FORMATS:
            raise ApiError(422, "invalid_image", "Upload a JPEG, PNG or WebP image.")
        image = ImageOps.exif_transpose(image)
        image.load()
    except ApiError:
        raise
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise ApiError(422, "invalid_image", "That file is not a valid image.")
    if image.width < 200 or image.height < 200:
        raise ApiError(422, "invalid_image", "Images must be at least 200 × 200 pixels.")
    return image.convert("RGB") if image.mode not in ("RGB", "RGBA") else image


def _renditions(image):
    """Yield (width, webp_bytes), never upscaling."""
    widths = [w for w in WIDTHS if w <= image.width] or [image.width]
    for width in widths:
        copy = image.copy()
        copy.thumbnail((width, width * 4), Image.LANCZOS)
        buffer = io.BytesIO()
        copy.save(buffer, "WEBP", quality=82, method=4)
        yield width, buffer.getvalue()


def save_image(file_storage):
    """Store an uploaded image. Returns {"url": largest rendition, "sizes": {"480": url, ...}}."""
    image = _load(file_storage)
    if current_app.config["STORAGE_DRIVER"] == "cloudinary":
        return _save_cloudinary(image)
    name = uuid.uuid4().hex
    folder = Path(current_app.config["UPLOAD_DIR"])
    folder.mkdir(parents=True, exist_ok=True)
    sizes = {}
    for width, data in _renditions(image):
        (folder / f"{name}-{width}.webp").write_bytes(data)
        sizes[str(width)] = f"/media/uploads/{name}-{width}.webp"
    return {"url": sizes[max(sizes, key=int)], "sizes": sizes}


def _save_cloudinary(image):
    parsed = urlparse(current_app.config["CLOUDINARY_URL"])  # cloudinary://key:secret@cloud_name
    cloud, key, secret = parsed.hostname, parsed.username, parsed.password
    if not (cloud and key and secret):
        raise ApiError(500, "storage_misconfigured", "Image storage is not configured correctly.")
    buffer = io.BytesIO()
    image.save(buffer, "WEBP", quality=88, method=4)
    params = {"folder": "cent-mira", "timestamp": str(int(time.time()))}
    to_sign = "&".join(f"{k}={params[k]}" for k in sorted(params)) + secret
    params.update(api_key=key, signature=hashlib.sha1(to_sign.encode()).hexdigest())
    try:
        response = requests.post(
            f"https://api.cloudinary.com/v1_1/{cloud}/image/upload", data=params,
            files={"file": ("upload.webp", buffer.getvalue(), "image/webp")}, timeout=30,
        )
        response.raise_for_status()
        url = response.json()["secure_url"]
    except (requests.RequestException, KeyError, ValueError):
        current_app.logger.exception("Cloudinary upload failed")
        raise ApiError(502, "storage_unavailable", "The image could not be stored. Please try again.")
    sizes = {
        str(w): url.replace("/upload/", f"/upload/c_limit,w_{w},q_auto,f_auto/", 1)
        for w in WIDTHS if w <= image.width
    } or {str(image.width): url}
    return {"url": url, "sizes": sizes}


def delete_image(sizes):
    """Best-effort removal of locally stored renditions."""
    folder = Path(current_app.config["UPLOAD_DIR"]).resolve()
    for url in (sizes or {}).values():
        if isinstance(url, str) and url.startswith("/media/uploads/"):
            target = (folder / Path(url).name).resolve()
            if target.parent == folder and target.exists():
                target.unlink()
