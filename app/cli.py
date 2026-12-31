"""Operational commands: `flask --app wsgi <command>`."""
import os

import click

from app.extensions import db
from app.models import User
from app.utils.validation import EMAIL_RE


def register_cli(app):
    @app.cli.command("create-admin")
    @click.option("--email", prompt=True)
    @click.option("--name", prompt=True)
    @click.option("--password", prompt=True, hide_input=True, confirmation_prompt=True)
    def create_admin(email, name, password):
        """Create an administrator, or promote an existing account."""
        email = email.strip().lower()
        if not EMAIL_RE.match(email):
            raise click.ClickException("Enter a valid email address.")
        if len(password) < 10:
            raise click.ClickException("Admin passwords must be at least 10 characters.")
        user = User.query.filter_by(email=email).first()
        if user:
            user.role, user.is_active = "admin", True
            user.set_password(password)
            user.token_version += 1
            click.echo(f"Promoted {email} to admin and reset the password.")
        else:
            user = User(email=email, name=name.strip(), role="admin")
            user.set_password(password)
            db.session.add(user)
            click.echo(f"Created admin {email}.")
        db.session.commit()

    @app.cli.command("seed")
    @click.option("--reset", is_flag=True, help="Delete existing catalogue, orders and demo users first.")
    @click.option("--no-orders", is_flag=True, help="Skip generating demo order history.")
    def seed(reset, no_orders):
        """Load the demo catalogue, content and (optionally) order history. Development only."""
        from app.seed import run_seed

        if app.config["ENV_NAME"] == "production":
            # Demo accounts must never reach a live store with the documented default passwords.
            for name in ("SEED_ADMIN_PASSWORD", "SEED_CUSTOMER_PASSWORD"):
                if len(os.getenv(name, "")) < 12:
                    raise click.ClickException(
                        f"Refusing to seed production: set {name} to a private value of at least 12 characters."
                    )
            if not click.confirm("This is a PRODUCTION environment. Load demo data anyway?", default=False):
                raise click.Abort()
        for line in run_seed(reset=reset, with_orders=not no_orders):
            click.echo(line)

    @app.cli.command("load-brand")
    @click.option("--once", is_flag=True, help="Do nothing if the brand catalogue was loaded before.")
    def load_brand(once):
        """Add the real Cent Mira pieces from the founder's brand material. Safe to run on a live store:
        it only adds what is missing and never changes or removes existing products."""
        from app.seed.brand import load_brand_catalogue

        for line in load_brand_catalogue(once=once):
            click.echo(line)

    @app.cli.command("add-brand-photos")
    @click.option("--once", is_flag=True, help="Do nothing if the photographs were added before.")
    def add_brand_photos(once):
        """Add the newer Cent Mira photographs to the brand's existing pieces. Safe on a live store:
        it only adds photographs a piece does not have yet and never removes or reorders any."""
        from app.seed.brand import add_new_brand_photos

        for line in add_new_brand_photos(once=once):
            click.echo(line)

    @app.cli.command("expire-orders")
    def expire_orders():
        """Release stock held by unpaid orders whose payment window has passed (run from cron)."""
        from app.services.orders import expire_stale_orders

        click.echo(f"Expired {expire_stale_orders()} unpaid order(s).")
