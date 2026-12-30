"""Throwaway server for the browser (Playwright) tests.

Builds a fresh SQLite database with the demo catalogue, then serves the API and the
built storefront from one origin, exactly as production does. Started automatically by
`npm run test:e2e` in frontend/; needs `npm run build` to have produced frontend/dist.
"""
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PORT = int(os.getenv("E2E_PORT", "5099"))
DB = ROOT / "instance" / "e2e.db"

os.environ.update({
    "APP_ENV": "development",
    "DATABASE_URL": "sqlite:///" + DB.as_posix(),
    "PUBLIC_URL": f"http://127.0.0.1:{PORT}",
    "PAYMENT_PROVIDER": "mock",
    "PAYSTACK_SECRET_KEY": "",
    "RATELIMIT_ENABLED": "false",
    "SMTP_HOST": "",
    "STORAGE_DRIVER": "local",
    "UPLOAD_DIR": str(ROOT / "instance" / "e2e-uploads"),
})
sys.path.insert(0, str(ROOT))

from flask_migrate import upgrade  # noqa: E402

from app import create_app  # noqa: E402
from app.seed import run_seed  # noqa: E402

if __name__ == "__main__":
    DB.parent.mkdir(exist_ok=True)
    for stale in (DB, DB.with_name(DB.name + "-journal")):
        if stale.exists():
            stale.unlink()
    app = create_app()
    if not (Path(app.config["FRONTEND_DIST"]) / "index.html").exists():
        sys.exit("frontend/dist is missing. Run `npm run build` in frontend/ first.")
    with app.app_context():
        upgrade(directory=str(ROOT / "migrations"))
        for line in run_seed():
            print(line)
    app.run(port=PORT, debug=False, threaded=True)
