/**
 * The whole business in one run: a shopper discovers a product, registers, pays,
 * and follows the order; an admin fulfils it; stock and access rules hold throughout.
 * Steps share state, so they run in order in one browser session per role.
 */
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { addFromProductPage, ADMIN, availableStock, fillDelivery, pickProduct, signIn, type Pick } from "./helpers";

test.describe.configure({ mode: "serial" });

const shopper = { name: "Ifeoma Tester", email: `ifeoma.${Date.now()}@example.com`, password: "Wardrobe-2026" };
let context: BrowserContext;
let page: Page;
let pick: Pick;
let stockBefore: number;
let orderNumber: string;

test.beforeAll(async ({ browser }) => {
  context = await browser.newContext();
  page = await context.newPage();
  pick = await pickProduct(context.request);
  stockBefore = pick.available;
});

test.afterAll(async () => {
  await context.close();
});

test("1. the homepage loads with real catalogue content", async () => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator("#hero-title")).toBeVisible();
  await expect(page.locator(".rail__item .product-card").first()).toBeVisible();
  await expect(page).toHaveTitle(/Cent Mira/);
  expect(errors).toEqual([]);
});

test("2. search finds a product by name", async () => {
  await page.getByRole("button", { name: "Search" }).click();
  const word = pick.name.split(" ")[0];
  await page.locator(".search__input").fill(word);
  await expect(page.locator(".search__hit").first()).toBeVisible();
  await page.locator(".search__input").press("Enter");
  await expect(page).toHaveURL(/\/shop\?q=/);
  await expect(page.locator(".product-card").first()).toBeVisible();
});

test("3. category and filters narrow the listing", async () => {
  await page.goto("/shop");
  await expect(page.locator(".product-card").first()).toBeVisible();
  const total = await page.locator(".product-card").count();
  expect(total).toBeGreaterThan(0);
  await page.goto("/shop?on_sale=1");
  await expect(page.locator(".product-card").first()).toBeVisible();
  const tags = await page.locator(".product-card .tag--sale").count();
  expect(tags).toBe(await page.locator(".product-card").count());
  await page.goto("/shop/outerwear");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/Outerwear/i);
});

test("4. product page: choosing a size and adding to the bag", async () => {
  await page.goto(`/products/${pick.slug}`);
  await page.locator(".pdp-buy__add").click();
  await expect(page.getByText("Please choose a size first.")).toBeVisible();
  await addFromProductPage(page, pick);
  const cart = await (await context.request.get("/api/v1/cart")).json();
  expect(cart.data.item_count).toBe(1);
  expect(cart.data.items[0].variant_id).toBe(pick.variantId);
});

test("5. a new customer registers and keeps the bag", async () => {
  await page.goto("/register?next=/bag");
  const form = page.locator("#main form");
  await form.locator('input[name="name"]').fill(shopper.name);
  await form.locator('input[name="email"]').fill(shopper.email);
  await form.locator('input[name="password"]').fill(shopper.password);
  await form.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/bag/);
  await expect(page.locator(".cart-line", { hasText: pick.name })).toBeVisible();
});

test("6. checkout reserves stock and sends the shopper to the payment page", async () => {
  await page.goto("/checkout");
  await fillDelivery(page, { name: shopper.name });
  await page.locator('.co-summary button[type="submit"]').click();
  await page.waitForURL(/\/pay\/sandbox\//);
  // Stock is held for the unpaid order straight away.
  expect(await availableStock(context.request, pick.slug, pick.variantId)).toBe(stockBefore - 1);
});

test("7. payment is verified by the server and the order is confirmed", async () => {
  await page.getByRole("button", { name: "Approve payment" }).click();
  await page.waitForURL(/\/orders\/CM-/, { timeout: 30_000 });
  await expect(page.locator(".order-steps")).toBeVisible();
  await expect(page.locator(".order__pills")).toContainText(/Paid/);
  orderNumber = new URL(page.url()).pathname.split("/").pop()!;
  expect(orderNumber).toMatch(/^CM-[A-Z0-9]{8}$/);
});

test("8. a forged payment callback cannot mark anything paid", async () => {
  await page.goto("/checkout/callback?reference=CM-FORGED-0001&status=success");
  await expect(page.getByText("We could not confirm this payment")).toBeVisible();
});

test("9. the order appears in the customer's history and the bag is empty", async () => {
  await page.goto("/account/orders");
  await expect(page.locator(".acct-order", { hasText: orderNumber })).toBeVisible();
  const cart = await (await context.request.get("/api/v1/cart")).json();
  expect(cart.data.item_count).toBe(0);
});

test("10. the sale reduced that variant's stock by exactly one", async () => {
  expect(await availableStock(context.request, pick.slug, pick.variantId)).toBe(stockBefore - 1);
});

test("11. a customer cannot reach the admin, in the interface or the API", async () => {
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "This area is for store staff." })).toBeVisible();
  await expect(page.locator(".adm-nav")).toHaveCount(0);
  const response = await context.request.get("/api/v1/admin/dashboard");
  expect(response.status()).toBe(403);
  const csrf = (await context.cookies()).find((cookie) => cookie.name === "csrf_access_token")!.value;
  const escalate = await context.request.patch("/api/v1/account/profile", {
    headers: { "X-Requested-With": "XMLHttpRequest", "X-CSRF-TOKEN": csrf },
    data: { name: shopper.name, role: "admin", is_admin: true },
  });
  expect(escalate.ok()).toBeTruthy();
  expect((await context.request.get("/api/v1/admin/dashboard")).status()).toBe(403);
});

test("12. an admin finds the order and fulfils it", async ({ browser }) => {
  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await signIn(admin, ADMIN.email, ADMIN.password);
  await admin.goto("/admin");
  await expect(admin.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();

  await admin.goto("/admin/orders");
  await admin.getByPlaceholder("Order number, name, email or phone").fill(orderNumber);
  await expect(admin).toHaveURL(/q=CM-/); // the list has been filtered by the search
  await expect(admin.locator("tbody tr, .adm-card-row").first()).toBeVisible();
  await admin.getByRole("link", { name: orderNumber }).first().click();
  await expect(admin).toHaveURL(new RegExp(`/admin/orders/${orderNumber}`));

  await admin.getByRole("button", { name: "Mark as packed" }).click();
  await expect(admin.getByRole("button", { name: "Mark as shipped" })).toBeVisible();
  await admin.getByRole("button", { name: "Mark as shipped" }).click();
  const dialog = admin.getByRole("dialog", { name: "Mark as shipped" });
  await dialog.getByLabel(/Carrier/).fill("GIG Logistics");
  await dialog.getByLabel(/Tracking number/).fill("GIG-778812");
  await dialog.getByRole("button", { name: "Mark as shipped" }).click();
  await expect(admin.getByRole("button", { name: "Mark as delivered" })).toBeVisible();
  await admin.getByRole("button", { name: "Mark as delivered" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Mark as delivered" }).click();
  // Delivery closes the order: nothing further to fulfil.
  await expect(admin.getByRole("button", { name: "Mark as delivered" })).toHaveCount(0);

  const detail = await (await adminContext.request.get(`/api/v1/admin/orders/${orderNumber}`)).json();
  expect(detail.data.status).toBe("completed");
  expect(detail.data.fulfilment_status).toBe("delivered");
  expect(detail.data.payment_status).toBe("paid");
  await adminContext.close();
});

test("13. the customer sees the delivered order with its tracking details", async () => {
  await page.goto(`/orders/${orderNumber}`);
  await expect(page.locator(".order__pills")).toContainText(/Delivered|Completed/);
  await expect(page.getByText("GIG-778812").first()).toBeVisible();
});

test("14. signing out ends the session", async () => {
  await page.goto("/account/security");
  await page.locator("#main").getByRole("button", { name: "Sign out" }).last().click();
  await expect(page).not.toHaveURL(/\/account\/security/);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login/);
});
