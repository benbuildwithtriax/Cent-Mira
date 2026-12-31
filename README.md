# Cent Mira

A full-stack fashion store: an editorial storefront, a customer account area, checkout with Paystack, and an admin dashboard for running the business. Prices are in Nigerian naira.

- **Backend:** Python 3.13, Flask, SQLAlchemy, PostgreSQL in production (SQLite for local development)
- **Frontend:** React 19, TypeScript, Vite; hand-written CSS design system, no UI framework
- **Deployment:** Vercel (`vercel.json`), or one Docker image that serves both the API and the built storefront

| Document | What it covers |
| --- | --- |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Going live on Vercel, Render or any Docker host; Paystack set-up; operations |
| [docs/API.md](docs/API.md) | Every endpoint, request rules, order and payment states |
| [docs/IMAGES.md](docs/IMAGES.md) | Where the photography comes from, licence and credits |
| [.env.example](.env.example) | Every environment variable, with explanations |

## Run it locally

You need Python 3.11+ and Node.js 20+.

```sh
# 1. Backend
python -m venv .venv
.venv\Scripts\activate            # macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
copy .env.example .env            # macOS/Linux: cp .env.example .env   (defaults work as they are)

flask --app wsgi db upgrade       # create the database (SQLite file in instance/)
flask --app wsgi seed             # load the demo catalogue, customers and order history
flask --app wsgi load-brand       # or: add only the real Cent Mira pieces (safe on a live store)
flask --app wsgi add-brand-photos # add newer product photographs to pieces already in the store
python run.py                     # API on http://127.0.0.1:5000

# 2. Frontend (second terminal)
cd frontend
npm install
npm run dev                       # storefront on http://localhost:5173
```

Open <http://localhost:5173>. The seed command prints two demo sign-ins:

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@centmira.test` | `CentMira-Admin-2026` |
| Customer | `ada@example.com` | `Shopper-2026` |

These are development defaults. Override them with `SEED_ADMIN_PASSWORD` and `SEED_CUSTOMER_PASSWORD`; seeding a production database is refused unless you do. The admin lives at <http://localhost:5173/admin>.

If port 5000 is already in use, start the API with `PORT=5050 python run.py` and the frontend with `VITE_API_TARGET=http://127.0.0.1:5050 npm run dev` (PowerShell: `$env:PORT=5050; python run.py`).

### Payments in development

With no `PAYSTACK_SECRET_KEY`, checkout uses a built-in **sandbox gateway**: you are sent to a clearly labelled test page where you choose "approve" or "decline", and the order is then verified through the same server-side path a real payment takes. To rehearse against Paystack itself, put a `sk_test_…` key in `.env`. The sandbox gateway cannot be enabled in production.

### Email in development

Without SMTP settings, emails (order confirmation, password reset links) are printed in the API's terminal instead of being sent.

## Database

- **Local:** SQLite at `instance/cent_mira.db`, created by `flask --app wsgi db upgrade`.
- **Production:** PostgreSQL. Set `DATABASE_URL`; the container applies migrations on every start.
- **Local PostgreSQL (optional):** create a database and set `DATABASE_URL=postgresql://user:password@localhost:5432/centmira` in `.env`, then run the same two commands.
- **Changing the schema:** edit the models, run `flask --app wsgi db migrate -m "what changed"`, read the generated file in `migrations/versions/`, and commit it.
- **Starting over locally:** `flask --app wsgi seed --reset` replaces the demo data.

Money is stored as whole kobo (integers), never as floating-point numbers.

## Tests

```sh
# Backend: API, checkout, payments, inventory, admin, security
pytest

# The same suite against PostgreSQL
set TEST_DATABASE_URL=postgresql://user:password@localhost:5432/centmira_test   # PowerShell: $env:TEST_DATABASE_URL="..."
pytest

# Frontend unit tests
cd frontend
npm test

# Browser tests: the full customer and admin journey against the real stack
npm run build
npm run test:e2e
```

The browser tests start their own server (`tests/e2e_server.py`) on port 5099 with a fresh demo database and the sandbox payment gateway, and drive the Chrome installed on your machine. Use `npx playwright install chromium` and `E2E_CHANNEL=` (empty) to run them with Playwright's own browser instead.

## How it is put together

```
app/
  __init__.py        application factory, security headers, session handling
  config.py          environment-driven settings; production refuses weak configuration
  models/            users, products and variants, bags, orders, payments, coupons, inventory ledger
  services/          business rules: pricing, bag, orders, inventory, payments, email, image storage
  blueprints/        HTTP routes: auth, products, carts, orders, payments, account, content, admin, web
  seed/              demo catalogue, bundled photography
  cli.py             create-admin, seed, load-brand, add-brand-photos, expire-orders
migrations/          Alembic migrations
tests/               backend tests, browser-test server
frontend/
  src/styles/        design tokens and component styles
  src/components/    shared interface pieces, header, footer, bag drawer
  src/pages/         storefront, checkout and account pages
  src/admin/         admin dashboard
  e2e/               browser tests
```

**Routes stay thin; services hold the rules.** A route validates input and calls a service. Pricing, stock and order transitions each live in one place, so the storefront and the admin cannot disagree.

**One origin.** In production Flask serves the built storefront and the API from the same address. Sessions are httpOnly cookies, so no token is ever readable by page scripts, and no cross-origin access needs to be opened. For each page URL the server fills in the title, description, canonical link, Open Graph tags and structured data before sending the page, and it serves `/sitemap.xml` and `/robots.txt`.

**Stock is counted per variant** (a size and colour of a product) as *on hand* and *reserved*. Checkout reserves; a verified payment turns the reservation into a sale; cancelling, expiring or refunding gives the stock back. Each of these is a single guarded database update, so two shoppers cannot buy the last item, and each writes a line to an inventory ledger the admin can read.

**A payment counts only when the gateway says so.** The server asks Paystack for the outcome (on the shopper's return, and again by webhook), checks the amount and currency against the order, and applies the result once. Nothing the browser reports is trusted.

## Security summary

- Passwords hashed with a slow, salted algorithm; sessions in httpOnly, SameSite cookies with CSRF tokens on every write
- Changing or resetting a password signs out every other session; signing out revokes the token
- The admin role is read from the database on each request and can never be set through the API by a customer
- Server-side validation on every input; parameterised queries throughout; output escaped by React
- Rate limits on sign-in, registration, password reset, checkout and payment verification
- Uploads are decoded and re-encoded as images, size-limited, and given generated file names
- Content-Security-Policy, HSTS (production), no-sniff, frame and referrer headers on every response
- Secrets come only from environment variables; production will not start with missing or weak ones

## Licence and credits

Demo photography is from Unsplash under the Unsplash License; see [docs/IMAGES.md](docs/IMAGES.md). Typefaces: Fraunces and Bricolage Grotesque (SIL Open Font License), self-hosted.
