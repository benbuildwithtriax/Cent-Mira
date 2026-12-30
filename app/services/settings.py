"""Store configuration and editable storefront content (JSON documents in `site_settings`)."""
import copy

from app.extensions import db
from app.models import SiteSetting

NIGERIAN_STATES = [
    "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River",
    "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "FCT - Abuja", "Gombe", "Imo", "Jigawa", "Kaduna",
    "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun",
    "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara",
]

DEFAULTS = {
    "store": {
        "name": "Cent Mira",
        "support_email": "hello@centmira.example",
        "support_phone": "+234 800 000 0000",
        "instagram": "https://instagram.com/",
        "free_shipping_threshold": 15000000,  # kobo -> NGN 150,000
        "pay_on_delivery_enabled": True,
        "pay_on_delivery_states": ["Lagos"],
    },
    "announcement": {
        "enabled": True,
        "messages": [
            "Free delivery on orders over ₦150,000",
            "New season: The Dry Season Edit has landed",
            "Pay on delivery available within Lagos",
        ],
    },
    "hero": {
        "eyebrow": "Dry Season Edit — 2026",
        "headline": "Clothes with *dirt* under their nails.",
        "subheadline": "Earth-dyed staples and loud little details, cut in Lagos for people who dress like they mean it.",
        "cta_label": "Shop new arrivals",
        "cta_href": "/shop?sort=newest",
        "secondary_label": "Explore the edit",
        "secondary_href": "/collections",
        "image_url": "",
        "image_alt": "",
    },
    "campaign": {
        "enabled": True,
        "eyebrow": "First order",
        "headline": "Ten percent off, *on the house.*",
        "body": "New here? Use the code at checkout and take ten percent off your first Cent Mira order.",
        "cta_label": "Start shopping",
        "cta_href": "/shop",
        "coupon_code": "FIRSTCENT",
        "image_url": "",
    },
    "story": {
        "eyebrow": "The Cent Mira way",
        "headline": "Made slow. Worn hard. *Kept long.*",
        "body": "We started Cent Mira with one rail of overshirts and a stubborn idea: that everyday clothes should feel like they came from somewhere. Every piece is cut in small runs, dyed in colours borrowed from the ground, and finished by people we know by name.",
        "image_url": "",
        "points": [
            {"title": "Small runs", "text": "We cut in batches of a few hundred, so nothing sits in a warehouse."},
            {"title": "Earth palette", "text": "Greens, clays and stones that get better the more you wash them."},
            {"title": "Fair making", "text": "Sewn by partner workshops in Lagos and Aba, paid above market rate."},
        ],
    },
}

PUBLIC_KEYS = ("store", "announcement", "hero", "campaign", "story")


def get_setting(key):
    default = copy.deepcopy(DEFAULTS.get(key, {}))
    row = db.session.get(SiteSetting, key)
    if row and isinstance(row.value, dict):
        default.update(row.value)
    return default


def set_setting(key, value):
    row = db.session.get(SiteSetting, key)
    if row:
        row.value = value
    else:
        db.session.add(SiteSetting(key=key, value=value))


def all_settings():
    return {key: get_setting(key) for key in PUBLIC_KEYS}
