/** Back office: every page loads from real data, and the less-travelled actions work end to end. */
import { expect, test, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";
import { ADMIN, availableStock, pickProduct, signIn } from "./helpers";

test.describe.configure({ mode: "serial" });

let context: BrowserContext;
let page: Page;
const pageErrors: string[] = [];

async function write(request: APIRequestContext, method: "post" | "put" | "patch" | "delete", path: string, data?: unknown) {
  const csrf = (await context.cookies()).find((cookie) => cookie.name === "csrf_access_token")!.value;
  return request[method](`/api/v1/admin${path}`, { headers: { "X-Requested-With": "XMLHttpRequest", "X-CSRF-TOKEN": csrf }, data });
}

test.beforeAll(async ({ browser }) => {
  context = await browser.newContext();
  page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await signIn(page, ADMIN.email, ADMIN.password);
});

test.afterAll(async () => {
  await context.close();
});

test("every admin page renders its data without errors", async () => {
  const pages = [
    "/admin", "/admin/orders", "/admin/customers", "/admin/reviews", "/admin/products", "/admin/products/new",
    "/admin/inventory", "/admin/categories", "/admin/collections", "/admin/coupons", "/admin/content",
    "/admin/subscribers", "/admin/shipping", "/admin/settings",
  ];
  for (const path of pages) {
    const failures: string[] = [];
    const onResponse = (response: { status(): number; url(): string }) => {
      if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`);
    };
    page.on("response", onResponse);
    await page.goto(path);
    await expect(page.locator("h1.adm-title").first(), path).toBeVisible();
    await page.waitForLoadState("networkidle");
    page.off("response", onResponse);
    expect(failures, path).toEqual([]);
  }
  expect(pageErrors).toEqual([]);
});

test("dashboard figures change with the date range", async () => {
  const totals: number[] = [];
  for (const days of [7, 90]) {
    const body = await (await context.request.get(`/api/v1/admin/dashboard?days=${days}`)).json();
    totals.push(JSON.stringify(body.data).length);
  }
  await page.goto("/admin");
  await page.getByRole("button", { name: "Last 90 days" }).click();
  await expect(page).toHaveURL(/days=90/);
  await expect(page.locator("svg").first()).toBeVisible();
  expect(totals[0]).not.toBe(totals[1]);
});

test("a stock adjustment is applied, recorded, and visible to shoppers", async () => {
  const pick = await pickProduct(context.request, 3);
  const before = await availableStock(context.request, pick.slug, pick.variantId);
  const response = await write(context.request, "post", `/inventory/${pick.variantId}/adjust`, { delta: -2, reason: "damaged", note: "E2E check" });
  expect(response.ok(), await response.text()).toBeTruthy();
  expect(await availableStock(context.request, pick.slug, pick.variantId)).toBe(before - 2);
  const ledger = await (await context.request.get(`/api/v1/admin/inventory/transactions?variant_id=${pick.variantId}`)).json();
  expect(JSON.stringify(ledger.data)).toContain("E2E check");
  // Stock can never be driven below zero.
  const tooMuch = await write(context.request, "post", `/inventory/${pick.variantId}/adjust`, { delta: -9999, reason: "damaged" });
  expect(tooMuch.ok()).toBeFalsy();
  expect(await availableStock(context.request, pick.slug, pick.variantId)).toBe(before - 2);
});

test("a pay-on-delivery order is fulfilled and its cash recorded", async ({ browser }) => {
  const shopper = await browser.newContext();
  const pick = await pickProduct(shopper.request, 4);
  const headers = { "X-Requested-With": "XMLHttpRequest" };
  await shopper.request.post("/api/v1/cart/items", { headers, data: { variant_id: pick.variantId, quantity: 1 } });
  const methods = await (await shopper.request.get("/api/v1/shipping-methods?state=Lagos")).json();
  const list = (methods.data.methods || methods.data) as { id: number; allows_pay_on_delivery?: boolean; pay_on_delivery?: boolean }[];
  const method = list.find((item) => item.allows_pay_on_delivery ?? item.pay_on_delivery ?? true)!;
  const placed = await shopper.request.post("/api/v1/checkout", {
    headers,
    data: {
      email: `cod.${Date.now()}@example.com`, phone: "+2348035550101", full_name: "Cash Buyer", line1: "4 Awolowo Road",
      city: "Ikoyi", state: "Lagos", shipping_method_id: method.id, payment_method: "pay_on_delivery",
    },
  });
  expect(placed.ok(), await placed.text()).toBeTruthy();
  const number = (await placed.json()).data.order.number as string;
  await shopper.close();

  await page.goto(`/admin/orders/${number}`);
  await expect(page.getByRole("button", { name: "Record payment received" })).toBeVisible();
  await page.getByRole("button", { name: "Mark as packed" }).click();
  await expect(page.getByRole("button", { name: "Mark as shipped" })).toBeVisible();
  await page.getByRole("button", { name: "Record payment received" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByRole("button", { name: "Record payment received" })).toHaveCount(0);
  const detail = await (await context.request.get(`/api/v1/admin/orders/${number}`)).json();
  expect(detail.data.payment_status).toBe("paid");
  expect(detail.data.fulfilment_status).toBe("packed");
});

test("a coupon created in the admin works at the bag, then stops when disabled", async ({ browser }) => {
  const code = `E2E${Date.now().toString().slice(-6)}`;
  await page.goto("/admin/coupons");
  const definition = { code, description: "Browser test", type: "percent", value: 15, min_subtotal: 0, is_active: true };
  const created = await write(context.request, "post", "/coupons", definition);
  expect(created.ok(), await created.text()).toBeTruthy();
  const coupon = (await created.json()).data;

  const shopper = await browser.newContext();
  const headers = { "X-Requested-With": "XMLHttpRequest" };
  const pick = await pickProduct(shopper.request, 5);
  await shopper.request.post("/api/v1/cart/items", { headers, data: { variant_id: pick.variantId, quantity: 3 } });
  const applied = await shopper.request.post("/api/v1/cart/coupon", { headers, data: { code } });
  expect(applied.ok(), await applied.text()).toBeTruthy();
  expect((await applied.json()).data.discount_total).toBeGreaterThan(0);

  const disabled = await write(context.request, "put", `/coupons/${coupon.id}`, { ...definition, is_active: false });
  expect(disabled.ok(), await disabled.text()).toBeTruthy();
  const cart = await (await shopper.request.get("/api/v1/cart")).json();
  expect(cart.data.discount_total).toBe(0);
  await shopper.close();
  await page.reload();
  await expect(page.getByText(code).first()).toBeVisible();
});

test("homepage content edited in the admin shows on the storefront", async () => {
  const settings = await (await context.request.get("/api/v1/admin/settings")).json();
  const announcement = settings.data.announcement;
  const text = `Studio sale ends Sunday ${Date.now().toString().slice(-4)}`;
  const saved = await write(context.request, "put", "/settings/announcement", { enabled: true, messages: [text] });
  expect(saved.ok(), await saved.text()).toBeTruthy();
  await page.goto("/");
  await expect(page.locator(".announce")).toContainText(text);
  await write(context.request, "put", "/settings/announcement", announcement);
});

test("disabling a customer signs them out everywhere", async ({ browser }) => {
  const shopper = await browser.newContext();
  const headers = { "X-Requested-With": "XMLHttpRequest" };
  const email = `blocked.${Date.now()}@example.com`;
  const registered = await shopper.request.post("/api/v1/auth/register", { headers, data: { name: "Blocked Buyer", email, password: "Wardrobe-2026" } });
  expect(registered.ok()).toBeTruthy();
  const id = (await registered.json()).data.id ?? (await registered.json()).data.user.id;
  expect((await shopper.request.get("/api/v1/account/overview")).status()).toBe(200);

  const disabled = await write(context.request, "patch", `/customers/${id}`, { is_active: false });
  expect(disabled.ok(), await disabled.text()).toBeTruthy();
  expect((await shopper.request.get("/api/v1/account/overview")).status()).toBe(401);
  const login = await shopper.request.post("/api/v1/auth/login", { headers, data: { email, password: "Wardrobe-2026" } });
  expect(login.ok()).toBeFalsy();
  await shopper.close();

  // An admin cannot lock themselves out.
  const me = await (await context.request.get("/api/v1/auth/me")).json();
  const self = await write(context.request, "patch", `/customers/${me.data.id ?? me.data.user.id}`, { is_active: false });
  expect(self.status()).toBe(409);
});
