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

# Brand wording below is the founder's own, from the Cent Mira brand material. Business facts that
# only the owner can confirm (contact details, free-delivery threshold, pay on delivery) start empty
# or switched off and are set in Admin -> Settings.
DEFAULTS = {
    "store": {
        "name": "Cent Mira",
        "support_email": "",
        "support_phone": "",
        "instagram": "",
        "free_shipping_threshold": 0,  # kobo; 0 means no free-delivery offer
        "pay_on_delivery_enabled": False,
        "pay_on_delivery_states": [],  # empty means every state, once enabled
    },
    "announcement": {
        "enabled": True,
        "messages": [
            "Wear your story. Live your freedom.",
            "Delivering to every state in Nigeria",
            "Freedom has a style",
        ],
    },
    "hero": {
        "eyebrow": "Free Lifestyle",
        "headline": "Wear your story. *Live your freedom.*",
        "subheadline": "A lifestyle inspired by freedom, growth, ambition and abundance.",
        "cta_label": "Shop collection",
        "cta_href": "/shop",
        "secondary_label": "Our story",
        "secondary_href": "/about",
        "image_url": "",  # empty: the storefront uses the Cent Mira campaign photograph
        "image_alt": "",
    },
    "campaign": {
        "enabled": False,
        "eyebrow": "",
        "headline": "",
        "body": "",
        "cta_label": "Shop collection",
        "cta_href": "/shop",
        "coupon_code": "",
        "image_url": "",
    },
    "story": {
        "eyebrow": "Our story",
        "headline": "We are more than *what we wear*",
        "body": "We are the stories we carry, the dreams we pursue and the freedom we create. Cent Mira is a fashion and lifestyle brand inspired by growth, ambition, self-expression and abundance. Every piece represents a journey. Every collection carries an identity. Every individual has a story worth expressing. We believe in becoming more, living freely and creating a life beyond limitations.",
        "image_url": "",
        "points": [
            {"title": "A journey", "text": "Every piece represents a journey."},
            {"title": "An identity", "text": "Every collection carries an identity."},
            {"title": "A story", "text": "Every individual has a story worth expressing."},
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
