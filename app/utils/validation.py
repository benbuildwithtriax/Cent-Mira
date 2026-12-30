"""A tiny validator that collects field errors and raises one ApiError."""
import re

from app.utils.api import ApiError

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$")
PHONE_RE = re.compile(r"^\+?[0-9][0-9\s\-]{6,18}$")
HEX_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
MISSING = object()


class V:
    def __init__(self, data):
        self.data = data if isinstance(data, dict) else {}
        self.errors = {}
        self.clean = {}

    def has(self, key):
        return key in self.data

    def _raw(self, key, required, default):
        value = self.data.get(key, MISSING)
        if value is MISSING or value is None or (isinstance(value, str) and not value.strip()):
            if required:
                self.errors[key] = "This field is required."
            return MISSING if default is MISSING else default, False
        return value, True

    def _set(self, key, value):
        if value is not MISSING:
            self.clean[key] = value
        return None if value is MISSING else value

    def string(self, key, required=False, max_len=255, min_len=0, default=MISSING, choices=None):
        value, present = self._raw(key, required, default)
        if present:
            if not isinstance(value, str):
                self.errors[key] = "Must be text."
                return None
            value = value.strip()
            if len(value) > max_len:
                self.errors[key] = f"Must be at most {max_len} characters."
            elif len(value) < min_len:
                self.errors[key] = f"Must be at least {min_len} characters."
            elif choices and value not in choices:
                self.errors[key] = "Must be one of: " + ", ".join(choices) + "."
        return self._set(key, value)

    def email(self, key="email", required=True):
        value = self.string(key, required=required, max_len=120)
        if value and key not in self.errors:
            value = value.lower()
            if not EMAIL_RE.match(value):
                self.errors[key] = "Enter a valid email address."
            self.clean[key] = value
        return value

    def phone(self, key="phone", required=False):
        value = self.string(key, required=required, max_len=20)
        if value and key not in self.errors and not PHONE_RE.match(value):
            self.errors[key] = "Enter a valid phone number."
        return value

    def integer(self, key, required=False, min_value=None, max_value=None, default=MISSING):
        value, present = self._raw(key, required, default)
        if present:
            if isinstance(value, bool) or not isinstance(value, (int, float, str)):
                self.errors[key] = "Must be a whole number."
                return None
            try:
                number = float(value)
                if number != int(number):
                    raise ValueError
                value = int(number)
            except (ValueError, OverflowError):
                self.errors[key] = "Must be a whole number."
                return None
            if min_value is not None and value < min_value:
                self.errors[key] = f"Must be at least {min_value}."
            elif max_value is not None and value > max_value:
                self.errors[key] = f"Must be at most {max_value}."
        return self._set(key, value)

    def boolean(self, key, default=MISSING):
        value = self.data.get(key, MISSING)
        if value is MISSING or value is None:
            return self._set(key, default)
        if not isinstance(value, bool):
            self.errors[key] = "Must be true or false."
            return None
        return self._set(key, value)

    def list_of(self, key, kind=str, default=MISSING, max_items=200):
        value = self.data.get(key, MISSING)
        if value is MISSING or value is None:
            return self._set(key, default)
        if not isinstance(value, list) or len(value) > max_items or any(
            isinstance(v, bool) or not isinstance(v, kind) for v in value
        ):
            self.errors[key] = "Must be a list."
            return None
        return self._set(key, value)

    def hex_color(self, key, required=False):
        value = self.string(key, required=required, max_len=7)
        if value and key not in self.errors and not HEX_RE.match(value):
            self.errors[key] = "Must be a hex colour like #6B7A4F."
        return value

    def fail(self, key, message):
        self.errors[key] = message

    def done(self):
        if self.errors:
            raise ApiError(422, "validation_error", "Please check the highlighted fields.", fields=self.errors)
        return self.clean


def validate_password(password, v, key="password"):
    if not isinstance(password, str) or len(password) < 8:
        v.fail(key, "Password must be at least 8 characters.")
    elif len(password) > 128:
        v.fail(key, "Password must be at most 128 characters.")
    elif not re.search(r"[A-Za-z]", password) or not re.search(r"[0-9]", password):
        v.fail(key, "Password must contain at least one letter and one number.")
