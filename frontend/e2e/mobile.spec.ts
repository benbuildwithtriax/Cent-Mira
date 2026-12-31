/** The same store on a phone: navigation, filters, product page and bag, with no sideways scroll. */
import { expect, test } from "@playwright/test";
import { expectNoSidewaysScroll, pickProduct } from "./helpers";

test("phone: menu, listing filters, product and bag", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.locator("#hero-title")).toBeVisible();
  await expectNoSidewaysScroll(page);

  await page.getByRole("button", { name: "Open menu" }).click();
  const menu = page.getByRole("dialog");
  await expect(menu).toBeVisible();
  await menu.getByRole("link", { name: /New in/ }).click();
  await expect(page).toHaveURL(/\/shop\?sort=newest/);
  await expect(page.locator(".product-card").first()).toBeVisible();
  await expectNoSidewaysScroll(page);

  const pick = await pickProduct(request, 2);
  await page.goto(`/products/${pick.slug}`);
  await page.locator(".pdp-size", { hasText: new RegExp(`^${pick.size}$`) }).click();
  await page.locator(".pdp-buy__add").click();
  await expect(page.getByRole("dialog").filter({ hasText: pick.name })).toBeVisible();
  await expectNoSidewaysScroll(page);

  await page.goto("/bag");
  await expect(page.locator(".cart-line", { hasText: pick.name })).toBeVisible();
  await expectNoSidewaysScroll(page);

  await page.goto("/checkout");
  await expect(page.locator("#co-email")).toBeVisible();
  await expectNoSidewaysScroll(page);
});
