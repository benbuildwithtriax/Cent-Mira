# Cent Mira API

Base path: `/api/v1`. JSON in, JSON out. The storefront and the admin are the only intended clients, and they call it from the same origin.

## Conventions

**Success**

```json
{ "data": { }, "meta": { "page": 1, "pages": 3, "total": 29, "per_page": 12 }, "message": "Optional human text" }
```

`meta` appears on paginated lists; `message` only when there is something to say.

**Failure**

```json
{ "error": { "code": "validation_error", "message": "Check the highlighted fields.", "fields": { "email": "Enter a valid email address." } } }
```

Common codes: `validation_error` (422), `invalid_credentials`, `auth_required`, `token_expired`, `session_invalid`, `csrf_failed` (401), `forbidden`, `account_disabled` (403), `not_found` (404), `email_taken`, `out_of_stock`, `stock_changed`, `cart_empty`, `coupon_invalid`, `invalid_transition`, `not_payable` (409), `invalid_image` (422), `rate_limited` (429), `payment_unavailable` (502).

**Money** is always an integer number of **kobo** (₦1 = 100 kobo), currency `NGN`. **Times** are UTC, ISO 8601 with a `Z` suffix.

## Authentication and request rules

- Signing in sets two httpOnly cookies: an access token (path `/api/`, 30 minutes) and a refresh token (path `/api/v1/auth/`, 30 days). JavaScript cannot read them.
- Every `POST`, `PUT`, `PATCH` and `DELETE` must send the header `X-Requested-With: XMLHttpRequest`. The only exception is the Paystack webhook, which is authenticated by its signature.
- Signed-in unsafe requests must also send `X-CSRF-TOKEN` with the value of the readable `csrf_access_token` cookie (`csrf_refresh_token` for `/auth/refresh`).
- When the access token expires the API answers `401 token_expired`; call `POST /auth/refresh` and retry once.
- Changing or resetting a password, or an admin disabling the account, invalidates every existing session for that user.
- The role is read from the database on every request. Nothing the client sends can grant admin access.
- Guests get an httpOnly `cm_cart` cookie that identifies their bag. On sign-in or registration the guest bag is merged into the account's bag.

## Public endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Liveness and database check. |
| GET | `/site` | Store settings, announcement, categories, collections, Nigerian states: everything the page shell needs. |
| GET | `/home` | Homepage content: hero, campaign, story, new arrivals, best sellers, featured, trending, collections, reviews. |
| POST | `/newsletter` | Subscribe `{ email, source? }`. |
| GET | `/products` | Product list. Query: `q`, `category`, `collection`, `size`, `color`, `in_stock=1`, `on_sale=1`, `featured=1`, `new=1`, `min_price`, `max_price` (kobo), `sort` = `featured` \| `newest` \| `price_asc` \| `price_desc` \| `best_selling`, `page`, `per_page`; or `slugs=a,b,c` to fetch specific products. |
| GET | `/products/facets` | Sizes, colours and price range available for the same scope (`q`, `category`, `collection`). |
| GET | `/search/suggest?q=` | Quick results for the search overlay. |
| GET | `/products/<slug>` | Product detail with variants, images, related products and rating summary. |
| GET | `/products/<slug>/reviews` | Published reviews, paginated. |
| POST | `/products/<slug>/reviews` | Signed-in customers only, one review per product: `{ rating, title?, body }`. Reviews are published after an admin approves them; reviews from customers who bought the product are marked verified. |
| GET | `/categories`, `/categories/<slug>` | Categories. |
| GET | `/collections`, `/collections/<slug>` | Collections. |
| GET | `/shipping-methods?state=Lagos` | Delivery options and prices for a state. |

## Session

| Method | Path | Body |
| --- | --- | --- |
| POST | `/auth/register` | `{ name, email, password, phone? }`. Passwords need 8+ characters with a letter and a digit. |
| POST | `/auth/login` | `{ email, password }` |
| POST | `/auth/refresh` | none |
| POST | `/auth/logout` | none |
| GET | `/auth/me` | Returns the user or `null`; never a 401. |
| POST | `/auth/forgot-password` | `{ email }`. Always answers the same way, whether or not the account exists. |
| POST | `/auth/reset-password` | `{ token, password }`. Tokens are single-use and expire. |
| POST | `/auth/change-password` | `{ current_password, new_password }` |

## Bag and checkout

| Method | Path | Body |
| --- | --- | --- |
| GET | `/cart` | The bag with lines, totals, applied coupon and any stock issues. |
| POST | `/cart/items` | `{ variant_id, quantity? }` |
| PATCH | `/cart/items/<id>` | `{ quantity }` (0 removes the line) |
| DELETE | `/cart/items/<id>` | none |
| POST | `/cart/coupon` | `{ code }` |
| DELETE | `/cart/coupon` | none |
| POST | `/checkout` | See below. |

**Checkout request**

```json
{
  "email": "ada@example.com",
  "phone": "+2348012345678",
  "full_name": "Ada Obi",
  "line1": "12 Admiralty Way",
  "line2": "",
  "city": "Lekki",
  "state": "Lagos",
  "shipping_method_id": 1,
  "payment_method": "online",
  "note": "",
  "save_address": false,
  "idempotency_key": "a-random-string-per-checkout-attempt"
}
```

`payment_method` is `online` or `pay_on_delivery` (offered only where the chosen delivery option allows it). Repeating a request with the same `idempotency_key` returns the original order instead of creating another.

**Checkout response** (201)

```json
{
  "data": {
    "order": { "number": "CM-7K2M9QXA", "status": "pending", "payment_status": "pending", "total": 4350000 },
    "order_token": "guest-access-token",
    "payment": { "reference": "CM7K2M9QXA1", "authorization_url": "https://checkout.paystack.com/…", "provider": "paystack" }
  }
}
```

The server prices the order itself from the database, reserves the stock, and only then opens a payment session. `payment` is `null` for pay on delivery. Send the shopper to `authorization_url`.

## Orders and payments

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/orders/<number>` | Order detail. The owner (signed in) or a guest with `?token=<order_token>`. |
| POST | `/orders/track` | `{ number, email }`. Returns the order and a guest token. |
| POST | `/orders/<number>/pay` | Start a new payment attempt for an unpaid order. |
| POST | `/orders/<number>/cancel` | Cancel an unpaid or not-yet-shipped order, releasing or restoring stock. |
| POST | `/payments/verify` | `{ reference }`. Asks the gateway for the real outcome and applies it. Called when the shopper returns from the gateway. |
| POST | `/payments/paystack/webhook` | Paystack server-to-server events. Verified with the `X-Paystack-Signature` HMAC-SHA512 of the raw body. |
| GET, POST | `/payments/sandbox/<reference>` | Development gateway only; returns 404 in production. |

An order is marked paid only when the gateway itself reports success for the right amount and currency, through `/payments/verify` or the webhook. Both paths are idempotent, so receiving both (or the same one twice) is harmless. A browser saying "payment succeeded" changes nothing.

### Order states

| Field | Values and transitions |
| --- | --- |
| `status` | `pending` → `confirmed` → `completed`; `pending`, `confirmed` or `on_hold` → `cancelled`; `confirmed` ↔ `on_hold` |
| `payment_status` | `pending` → `paid` or `failed`; `paid` → `refund_pending` → `refunded` |
| `fulfilment_status` | `unfulfilled` → `packed` → `shipped` → `delivered` |
| `stock_state` | `reserved` → `committed` (paid) or `released` (cancelled or expired); `committed` → `restored` (cancelled or refunded after payment) |

Unpaid online orders hold their stock for `ORDER_RESERVATION_MINUTES` (30 by default), then expire and release it. If a payment lands after expiry, the stock is reserved again when available; otherwise the order is flagged `refund_pending` for an admin to refund.

## Account (signed-in customers)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/account/overview` | Recent orders, counts, default address. |
| PATCH | `/account/profile` | `{ name, phone? }` |
| PUT | `/account/preferences` | Saved sizes and email preferences. |
| GET, POST | `/account/addresses` | List or add an address. |
| PUT, DELETE | `/account/addresses/<id>` | Edit or remove. |
| GET | `/account/orders` | Order history, paginated. |
| GET | `/account/wishlist`, `/account/wishlist/ids` | Saved products. |
| PUT, DELETE | `/account/wishlist/<product_id>` | Save or remove. |

## Admin (role `admin` only)

Every `/admin/…` route checks the role in the database before doing anything; customers receive `403 forbidden`.

| Area | Endpoints |
| --- | --- |
| Dashboard | `GET /admin/dashboard?days=7\|30\|90` |
| Products | `GET, POST /admin/products`; `GET, PUT, PATCH, DELETE /admin/products/<id>`; `POST, PUT /admin/products/<id>/images` (upload as multipart field `image`; reorder with a JSON list); `DELETE /admin/products/<id>/images/<image_id>`; `POST /admin/uploads` |
| Categories, collections | `GET, POST /admin/categories`, `PUT, DELETE /admin/categories/<id>`; same for `/admin/collections` |
| Orders | `GET /admin/orders`, `GET /admin/orders/export.csv`, `GET /admin/orders/<number>`, `POST …/status`, `POST …/fulfilment`, `POST …/mark-paid`, `POST …/refund`, `POST …/note` |
| Customers | `GET /admin/customers`, `GET, PATCH /admin/customers/<id>` |
| Inventory | `GET /admin/inventory`, `GET /admin/inventory/export.csv`, `POST /admin/inventory/<variant_id>/adjust`, `GET /admin/inventory/transactions` |
| Coupons, shipping | `GET, POST /admin/coupons`, `PUT, DELETE /admin/coupons/<id>`; same for `/admin/shipping-methods` |
| Reviews | `GET /admin/reviews`, `PATCH, DELETE /admin/reviews/<id>` |
| Content and settings | `GET /admin/settings`, `PUT /admin/settings/<key>` (`store`, `announcement`, `hero`, `campaign`, `story`) |
| Newsletter | `GET /admin/subscribers`, `GET /admin/subscribers/export.csv` |

Products that already appear on orders are archived instead of deleted, so order history stays intact. Every stock change, whoever makes it, is written to the inventory ledger.

## Rate limits

A general limit of 600 requests per minute per client applies, with tighter limits where abuse is likely: registration (10 per hour), sign-in (10 per minute, 60 per hour), password reset requests (5 per hour), checkout (20 per hour), payment verification (60 per hour), reviews and newsletter sign-ups (10 per hour). Over the limit the API answers `429 rate_limited`.

## Non-API routes

`/robots.txt`, `/sitemap.xml`, `/media/seed/…`, `/media/uploads/…`, and every other path, which returns the storefront page with the right title, description, canonical link, Open Graph tags and structured data for that URL.
