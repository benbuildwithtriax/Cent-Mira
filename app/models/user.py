from werkzeug.security import check_password_hash, generate_password_hash

from app.extensions import db
from app.utils.common import iso, utcnow

ROLES = ("customer", "admin")


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    name = db.Column(db.String(80), nullable=False)
    phone = db.Column(db.String(20))
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="customer", index=True)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    # Bumped on password change/reset so every previously issued token stops working.
    token_version = db.Column(db.Integer, nullable=False, default=0)
    preferences = db.Column(db.JSON, nullable=False, default=dict)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)
    last_login_at = db.Column(db.DateTime)

    addresses = db.relationship(
        "Address", back_populates="user", cascade="all, delete-orphan", order_by="Address.id"
    )

    __table_args__ = (db.CheckConstraint("role IN ('customer', 'admin')", name="role_valid"),)

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

    def to_dict(self):
        return {
            "id": self.id,
            "email": self.email,
            "name": self.name,
            "phone": self.phone,
            "role": self.role,
            "preferences": self.preferences or {},
            "created_at": iso(self.created_at),
        }


class Address(db.Model):
    __tablename__ = "addresses"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    label = db.Column(db.String(40), nullable=False, default="Home")
    full_name = db.Column(db.String(80), nullable=False)
    phone = db.Column(db.String(20), nullable=False)
    line1 = db.Column(db.String(160), nullable=False)
    line2 = db.Column(db.String(160))
    city = db.Column(db.String(80), nullable=False)
    state = db.Column(db.String(40), nullable=False)
    country = db.Column(db.String(2), nullable=False, default="NG")
    is_default = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    user = db.relationship("User", back_populates="addresses")

    def to_dict(self):
        return {
            "id": self.id,
            "label": self.label,
            "full_name": self.full_name,
            "phone": self.phone,
            "line1": self.line1,
            "line2": self.line2,
            "city": self.city,
            "state": self.state,
            "country": self.country,
            "is_default": self.is_default,
        }


class PasswordResetToken(db.Model):
    """Only a SHA-256 hash of the emailed token is stored."""

    __tablename__ = "password_reset_tokens"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = db.Column(db.String(64), unique=True, nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False)
    used_at = db.Column(db.DateTime)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    user = db.relationship("User")


class RevokedToken(db.Model):
    """JWT ids revoked at logout. Rows can be pruned once `expires_at` has passed."""

    __tablename__ = "revoked_tokens"

    id = db.Column(db.Integer, primary_key=True)
    jti = db.Column(db.String(36), unique=True, nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False, index=True)
