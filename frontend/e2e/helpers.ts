import { expect, type APIRequestContext, type Page } from "@playwright/test";

export const ADMIN = { email: "admin@centmira.test", password: "CentMira-Admin-2026" };

export interface Pick {
  slug: string;
  name: string;
  variantId: number;
  size: string;
  available: number;
}

/** A product with a single colour and a size that has comfortable stock, straight from the API. */
export async function pickProduct(request: APIRequestContext, index = 0): Promise<Pick> {
  const response = await request.get("/api/v1/products?in_stock=1&per_page=48&sort=newest");
  const products = (await response.json()).data as {
    slug: string;
    name: string;
    colors: unknown[];
    quick_variants: { id: number; size: string; available: number }[];
  }[];
  const usable = products.filter((p) => p.colors.length === 1 && p.quick_variants.some((v) => v.available >= 4));
  const product = usable[index];
  const variant = product.quick_variants.find((v) => v.available >= 4)!;
  return { slug: product.slug, name: product.name, variantId: variant.id, size: variant.size, available: variant.available };
}

export async function availableStock(request: APIRequestContext, slug: string, variantId: number): Promise<number> {
  const response = await request.get(`/api/v1/products/${slug}`);
  const product = (await response.json()).data as { variants: { id: number; available: number }[] };
  return product.variants.find((v) => v.id === variantId)!.available;
}

export async function addFromProductPage(page: Page, pick: Pick) {
  await page.goto(`/products/${pick.slug}`);
  await expect(page.getByRole("heading", { level: 1, name: pick.name })).toBeVisible();
  await page.locator(".pdp-size", { hasText: new RegExp(`^${pick.size}$`) }).click();
  await page.locator(".pdp-buy__add").click();
  await expect(page.locator(".drawer.is-open, .drawer[aria-hidden='false'], .drawer").filter({ hasText: pick.name }).first()).toBeVisible();
}

export async function fillDelivery(page: Page, details: { email?: string; name: string }) {
  if (details.email) await page.locator("#co-email").fill(details.email);
  await page.locator("#co-full_name").fill(details.name);
  await page.locator("#co-phone").fill("0803 555 0101");
  await page.locator("#co-line1").fill("12 Admiralty Way");
  await page.locator("#co-city").fill("Lekki");
  await page.locator("#co-state").selectOption("Lagos");
  await expect(page.locator('input[name="shipping_method"]').first()).toBeVisible();
}

export async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  const form = page.locator("#main form");
  await form.locator('input[name="email"]').fill(email);
  await form.locator('input[name="password"]').fill(password);
  await form.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/** Fails the test if the page is wider than the viewport. */
export async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}
