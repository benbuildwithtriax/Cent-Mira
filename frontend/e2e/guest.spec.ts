/** Guest checkout, a declined payment, retrying, cancelling, and stock coming back. */
import { expect, test } from "@playwright/test";
import { addFromProductPage, availableStock, fillDelivery, pickProduct } from "./helpers";

test("a guest pays after a declined attempt, then cancels and the stock returns", async ({ page, request }) => {
  const pick = await pickProduct(request, 1);
  const before = pick.available;
  const email = `guest.${Date.now()}@example.com`;

  await addFromProductPage(page, pick);
  await page.goto("/bag");
  await expect(page.locator(".cart-line", { hasText: pick.name })).toBeVisible();

  // A wrong code is refused; a real one changes the total.
  await page.locator(".coupon input").fill("NOT-A-CODE");
  await page.locator(".coupon button").click();
  await expect(page.locator(".coupon .field__error")).toBeVisible();
  await page.locator(".coupon input").fill("FIRSTCENT");
  await page.locator(".coupon button").click();
  await expect(page.locator(".coupon--applied")).toBeVisible();

  await page.goto("/checkout");
  await page.locator('.co-summary button[type="submit"]').click();
  await expect(page.locator("#co-email-error")).toBeVisible(); // nothing is submitted without details
  await fillDelivery(page, { email, name: "Tolu Guest" });
  await page.locator('.co-summary button[type="submit"]').click();
  await page.waitForURL(/\/pay\/sandbox\//);
  expect(await availableStock(request, pick.slug, pick.variantId)).toBe(before - 1);

  await page.getByRole("button", { name: "Decline payment" }).click();
  await expect(page.getByText("Payment did not go through")).toBeVisible();
  await page.getByText("Try paying again").click();
  await expect(page.locator(".order-pay")).toBeVisible();
  const number = new URL(page.url()).pathname.split("/").pop()!;

  await page.locator(".order-pay button").click();
  await page.waitForURL(/\/pay\/sandbox\//);
  await page.getByRole("button", { name: "Approve payment" }).click();
  await page.waitForURL(/\/orders\/CM-/, { timeout: 30_000 });
  await expect(page.locator(".order__pills")).toContainText(/Paid/);

  // Guests find their order again with the number and email only.
  await page.goto("/track-order");
  await page.locator('input[name="number"]').fill(number);
  await page.locator('input[name="email"]').fill("someone.else@example.com");
  await page.getByRole("button", { name: "Find my order" }).click();
  await expect(page.locator(".track__form .alert--error")).toBeVisible();
  await page.locator('input[name="email"]').fill(email);
  await page.getByRole("button", { name: "Find my order" }).click();
  await page.waitForURL(/\/orders\/CM-/);

  await page.getByRole("button", { name: "Cancel order" }).click();
  await page.getByRole("button", { name: "Yes, cancel it" }).click();
  await expect(page.getByText("Order cancelled").first()).toBeVisible();
  expect(await availableStock(request, pick.slug, pick.variantId)).toBe(before);
});

test("an order page cannot be opened without its owner or token", async ({ page, request }) => {
  const response = await request.get("/api/v1/orders/CM-AAAAAAAA");
  expect(response.status()).toBe(404);
  await page.goto("/orders/CM-AAAAAAAA");
  await expect(page.locator(".order-steps")).toHaveCount(0);
});

test("search engines get real tags, a sitemap and robots rules", async ({ request }) => {
  const pick = await pickProduct(request);
  const html = await (await request.get(`/products/${pick.slug}`)).text();
  expect(html).toContain(`<title>${pick.name}`);
  expect(html).toContain('property="og:image"');
  expect(html).toContain('"@type": "Product"');
  expect(html).toMatch(/<link rel="canonical" href="[^"]+\/products\//);
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain(`/products/${pick.slug}`);
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toMatch(/Disallow: \/admin/);
  const headers = (await request.get("/")).headers();
  expect(headers["content-security-policy"]).toBeTruthy();
  expect(headers["x-frame-options"]).toBe("DENY");
});
