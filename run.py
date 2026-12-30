"""Local development server: `python run.py` (API on http://127.0.0.1:5000, or $PORT)."""
import os

from app import create_app

app = create_app()

if __name__ == "__main__":
    app.run(debug=app.config.get("DEBUG", False), port=int(os.getenv("PORT", "5000")))
