"""Vercel build step (see vercel.json). Runs after Python dependencies are installed.

1. Builds the storefront into frontend/dist, which the Flask function reads at runtime.
2. Copies files that never change per request into public/, so Vercel's CDN serves them
   without waking the function. Flask still serves the same paths as a fallback.
3. On production deployments, brings the database schema up to date and, the first time only,
   adds the real Cent Mira pieces to an otherwise untouched catalogue.
"""
import importlib.util
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "frontend"
PUBLIC = ROOT / "public"


def run(command, cwd=ROOT):
    print(f"$ {' '.join(command)}", flush=True)
    subprocess.run(command, cwd=cwd, check=True, shell=os.name == "nt")


def build_storefront():
    run(["npm", "ci", "--no-audit", "--no-fund"], cwd=FRONTEND)
    run(["npm", "run", "build"], cwd=FRONTEND)
    if not (FRONTEND / "dist" / "index.html").is_file():
        sys.exit("Storefront build produced no frontend/dist/index.html")


def publish_static():
    # index.html is deliberately left out: Flask renders it with per-page SEO tags.
    shutil.rmtree(PUBLIC, ignore_errors=True)
    shutil.copytree(FRONTEND / "dist" / "assets", PUBLIC / "assets")
    shutil.copy2(FRONTEND / "dist" / "favicon.svg", PUBLIC / "favicon.svg")
    shutil.copytree(FRONTEND / "dist" / "brand", PUBLIC / "brand")
    shutil.copytree(ROOT / "app" / "seed" / "images", PUBLIC / "media" / "seed")


def migrate_database():
    if os.getenv("VERCEL") and os.getenv("VERCEL_ENV") != "production":
        print("Preview deployment: database migrations skipped.")
        return
    if not os.getenv("DATABASE_URL"):
        print("WARNING: DATABASE_URL is not set, so database migrations were skipped.")
        return
    if importlib.util.find_spec("flask") is None:
        print("WARNING: Flask is not importable in the build environment, so migrations were skipped.\n"
              "         Run them from your machine: flask --app wsgi db upgrade (see docs/DEPLOYMENT.md).")
        return
    run([sys.executable, "-m", "flask", "--app", "wsgi", "db", "upgrade"])
    # First deploy only: add the real Cent Mira pieces. Later deploys leave the catalogue alone.
    run([sys.executable, "-m", "flask", "--app", "wsgi", "load-brand", "--once"])
    # Once only: give those pieces the photographs that arrived after they were first loaded.
    run([sys.executable, "-m", "flask", "--app", "wsgi", "add-brand-photos", "--once"])


if __name__ == "__main__":
    build_storefront()
    publish_static()
    migrate_database()
