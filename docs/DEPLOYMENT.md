# Deploying Cent Mira

Cent Mira deploys as **one web service plus one PostgreSQL database**. The Flask app serves both the API and the built storefront, so there is a single origin, a single TLS certificate and no cross-origin configuration. It can run on Vercel (Option A) or as a Docker image on Render or any container host (Options B and C).

> **Status.** Nothing has been deployed yet, and the Docker image has not been built on the development machine (its Docker engine was not running). The application itself was tested against PostgreSQL 17 locally. The steps below are the prepared path; the first deploy is where they get proven.

## What you need

| Item | Why | Who provides it |
| --- | --- | --- |
| A Git remote with this code | Render builds from it | You (push the repository) |
| A Render account | Hosting and PostgreSQL | You |
| Paystack account and secret key | Taking payments | You (`sk_test_…` to rehearse, `sk_live_…` to trade) |
| SMTP credentials | Order and password-reset emails | Any provider (Brevo, Mailgun, Postmark, Zoho…) |
| A domain (optional) | Your own address | Your registrar |

## Option A: Vercel

Vercel runs the Flask app as a single function (entry point [`wsgi.py`](../wsgi.py)) and has no database or disk of its own, so three outside services stand in for what a server would provide.

> **Status.** The Vercel build script was run on the development machine, and the app was booted in production mode with Vercel's environment flags against PostgreSQL 17. No deployment to Vercel has been made; the first deploy is where the platform side gets proven.

| You need | Why | Example |
| --- | --- | --- |
| PostgreSQL | Vercel has no database | Neon (Vercel → Storage → Create Database), Supabase |
| Cloudinary account | Vercel's filesystem is read-only, so admin image uploads cannot be kept on disk | cloudinary.com |
| Redis (recommended) | Rate limits kept in memory reset whenever Vercel starts a new instance | Upstash (Vercel → Storage) |

1. In Vercel: **Add New → Project**, import the repository. Leave the framework, root directory, build and install settings as detected; [`vercel.json`](../vercel.json) supplies the build command.
2. Before the first deploy, add these under **Settings → Environment Variables** (Production):

   | Variable | Value |
   | --- | --- |
   | `APP_ENV` | `production` |
   | `SECRET_KEY` | random, 32+ characters |
   | `JWT_SECRET_KEY` | a different random value, 32+ characters |
   | `DATABASE_URL` | the PostgreSQL URL; use the **pooled** connection string if your provider offers one |
   | `PUBLIC_URL` | `https://<your-project>.vercel.app` or your domain, no trailing slash |
   | `PAYSTACK_SECRET_KEY` | `sk_test_…` to rehearse, `sk_live_…` to trade |
   | `STORAGE_DRIVER` | `cloudinary` |
   | `CLOUDINARY_URL` | `cloudinary://<api_key>:<api_secret>@<cloud_name>` |
   | `RATELIMIT_STORAGE_URI` | the Redis URL (`rediss://…`) |
   | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `MAIL_FROM` | from your email provider; without them emails are only logged |

   Generate each secret with `python -c "import secrets; print(secrets.token_urlsafe(48))"`. If any required value is missing or weak, the build or the first request fails and the log lists every problem.
3. Deploy. The build ([`scripts/vercel_build.py`](../scripts/vercel_build.py)) compiles the storefront, copies its static files to Vercel's CDN, and on production deployments runs the database migrations. Preview deployments never touch the database schema.
4. Create your administrator. Vercel has no shell, so run this on your own machine with `DATABASE_URL` set to the production database:

   ```sh
   # PowerShell:  $env:DATABASE_URL = "postgresql://…"
   # bash:        export DATABASE_URL="postgresql://…"
   flask --app wsgi create-admin
   ```

   If the build log says migrations were skipped, run `flask --app wsgi db upgrade` the same way first.
5. Sign in at `https://<your-address>/login`, open `/admin`, then follow **Connect Paystack** below.

Vercel-specific limits:

- **Uploads over about 4.5 MB are rejected by Vercel** before they reach the app. Resize large product photos first.
- **`PUBLIC_URL` must match the address customers use.** Change it and redeploy when you add a custom domain, or payment callbacks and email links will point at the old address.
- **Preview deployments use the same variables only if you tick "Preview"** when adding them. Give previews their own database, never the production one.
- With `STORAGE_DRIVER=local` the store still runs, but uploading an image in the admin fails.

## Option B: Render Blueprint

1. Push the repository to GitHub.
2. In Render: **New → Blueprint**, choose the repository. Render reads [`render.yaml`](../render.yaml) and proposes a web service `cent-mira`, a 1 GB disk for uploaded images, and a PostgreSQL database `cent-mira-db`.
3. Fill in the values Render asks for:
   - `PUBLIC_URL`: the address the store will have, for example `https://cent-mira.onrender.com` (no trailing slash). Update it if you add a custom domain later.
   - `PAYSTACK_SECRET_KEY`: from Paystack → Settings → API Keys & Webhooks.
   - `SMTP_HOST`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `MAIL_FROM`: from your email provider. Leave blank to start; emails are then written to the service log instead of being sent.
   
   `SECRET_KEY` and `JWT_SECRET_KEY` are generated by Render. `DATABASE_URL` is wired to the database automatically.
4. Click **Apply**. The build compiles the storefront, installs the Python dependencies, and on every start runs `flask db upgrade` before serving, so the schema is always current.
5. When the service is live, open **Shell** on the service and create your administrator:

   ```sh
   flask --app wsgi create-admin
   ```

   It asks for an email, a name and a password (10+ characters).
6. Sign in at `https://<your-address>/login`, then open `/admin`.

The store starts empty. Add categories, products and delivery options in the admin. If you want the demo catalogue on a staging site instead, set `SEED_ADMIN_PASSWORD` and `SEED_CUSTOMER_PASSWORD` (12+ characters each) and run `flask --app wsgi seed`; the command refuses to run in production without them.

### Connect Paystack

1. In Paystack → Settings → API Keys & Webhooks, set **Webhook URL** to:

   ```
   https://<your-address>/api/v1/payments/paystack/webhook
   ```

2. Nothing else is required: the callback URL is sent with each transaction, and the webhook is verified with your secret key.
3. Rehearse with a test key first: place an order, pay with a [Paystack test card](https://paystack.com/docs/payments/test-payments/), and confirm the order turns **Paid** in the admin and stock goes down. Then swap in the live key.

### Scheduled clean-up (optional)

Unpaid orders release their stock automatically the next time anyone uses checkout or opens an order. To release it on the clock even when the store is quiet, add a Render **Cron Job** using the same image, every 10 minutes:

```sh
flask --app wsgi expire-orders
```

## Option C: any Docker host (Railway, Fly.io, a VPS)

```sh
docker build -t cent-mira .
docker run -p 8000:8000 --env-file production.env -v cent-mira-media:/srv/instance cent-mira
```

Provide a PostgreSQL database and the variables below. The container listens on `$PORT` (default 8000), runs migrations on start, and exposes a health check at `/api/v1/health`.

## Production environment variables

| Variable | Required | Notes |
| --- | --- | --- |
| `APP_ENV` | yes | `production` (set by the Dockerfile). |
| `SECRET_KEY`, `JWT_SECRET_KEY` | yes | Random, 32+ characters each. |
| `DATABASE_URL` | yes | PostgreSQL URL. |
| `PUBLIC_URL` | yes | Must start with `https://`. |
| `PAYSTACK_SECRET_KEY` | yes | The sandbox gateway cannot run in production. |
| `STORAGE_DRIVER` | no | `local` (default) or `cloudinary`. |
| `UPLOAD_DIR` | with `local` | A directory on a persistent disk. |
| `CLOUDINARY_URL` | with `cloudinary` | `cloudinary://key:secret@cloud`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_USE_TLS`, `MAIL_FROM` | recommended | Without them, emails are only logged. |
| `RATELIMIT_STORAGE_URI` | recommended | A Redis URL, so rate limits are shared between workers. In-memory limits are per worker (per instance on Vercel). |
| `WEB_CONCURRENCY`, `GUNICORN_THREADS` | no | Default 2 workers × 4 threads. |
| `CORS_ORIGINS` | no | Leave empty; the storefront is same-origin. |

The application **refuses to start** in production if a secret is missing or short, `DATABASE_URL` is absent, `PUBLIC_URL` is not https, the sandbox gateway is selected, or rate limiting is switched off. The error names each problem.

## Things to check on the first deploy

These could not be verified without a hosting account, so check them deliberately:

1. **Build.** Neither the Vercel deployment nor the Docker image build has been run on the real platform yet. If the build fails, the log will point at the step.
2. **Upload permissions.** The container runs as an unprivileged user (uid 10001). If uploading a product image fails with a storage error, the mounted disk is not writable by that user: either switch to `STORAGE_DRIVER=cloudinary`, or remove the `USER centmira` line from the Dockerfile.
3. **Cloudinary.** The Cloudinary driver is implemented against Cloudinary's documented upload API but has not been exercised with a real account.
4. **Email.** SMTP sending has not been exercised with a real provider. Place an order and request a password reset to confirm both arrive.
5. **Live payment.** Paystack was tested with simulated gateway responses and signed webhooks only. Complete one real test-mode payment before switching to the live key.

## Routine operations

| Task | Command |
| --- | --- |
| Create or promote an admin | `flask --app wsgi create-admin` |
| Apply migrations by hand | `flask --app wsgi db upgrade` |
| Release expired unpaid orders | `flask --app wsgi expire-orders` |
| After changing models | `flask --app wsgi db migrate -m "describe change"`, review the file, commit it |

**Backups.** Use the database host's backups (Render: enable point-in-time recovery or schedule `pg_dump`). Uploaded images live on the disk or in Cloudinary; back those up separately.

**Logs.** The service logs requests and application events to standard output; read them in the host's log viewer. Set `LOG_LEVEL=DEBUG` temporarily to see more.

**Rotating secrets.** Changing `JWT_SECRET_KEY` signs everyone out. Changing `PAYSTACK_SECRET_KEY` takes effect on the next start.

## Before taking orders: store details the owner must supply

The storefront never shows information it cannot stand behind, so several things stay hidden or neutral until they are entered in the admin:

| What | Where | Until then |
| --- | --- | --- |
| Sizes and stock for each piece | Admin → Products | The piece shows as "Coming soon" with a first-access sign-up instead of an Add to bag button. |
| Delivery methods and prices (cover every state you serve) | Admin → Delivery | Checkout cannot be completed, and free-delivery and pay-on-delivery messages are hidden. |
| Real contact email, phone and Instagram | Admin → Storefront → Store | Placeholder values (addresses ending `.example` or `.test`, numbers like `+234 800 000 0000`, a bare `instagram.com` link) are not shown to customers. |
| Outgoing email (`SMTP_*` variables) | Hosting environment | No order or password-reset emails are sent; the site says so instead of promising them. |
| Size measurements | `frontend/src/components/catalog/SizeGuide.tsx` | The charts are hidden. Enter Cent Mira's real measurements and set `SIZE_CHARTS_CONFIRMED` to `true`. |

## Search engines

Public pages (home, shop, categories, collections, products, About, Help) are sent with their real content in the first response, plus titles, descriptions, canonical links, Open Graph tags and structured data (Organization, WebSite, Product with Offer, BreadcrumbList). `/sitemap.xml` lists them; `/robots.txt` keeps account, bag, checkout and admin pages out. Set `PUBLIC_URL` to the final domain so these links are correct, then submit the sitemap in Google Search Console.
