import { describe, expect, it } from "vitest";
import { discountPercent, fromKobo, money, plural, titleCase, toKobo } from "./format";

describe("money", () => {
  it("formats whole naira without decimals", () => {
    expect(money(5400000)).toBe("₦54,000");
    expect(money(0)).toBe("₦0");
    expect(money(null)).toBe("₦0");
  });

  it("keeps kobo when the amount is not whole", () => {
    expect(money(1234550)).toBe("₦12,345.50");
  });
});

describe("kobo conversion", () => {
  it("round-trips what an admin types into a price field", () => {
    expect(toKobo("54,000")).toBe(5400000);
    expect(toKobo("₦1,250.50")).toBe(125050);
    expect(toKobo(19.99)).toBe(1999);
    expect(toKobo("")).toBe(0);
    expect(fromKobo(5400000)).toBe("54000");
    expect(fromKobo(125050)).toBe("1250.50");
    expect(fromKobo(null)).toBe("");
  });
});

describe("discountPercent", () => {
  it("is zero unless the compare-at price is higher", () => {
    expect(discountPercent(4000, null)).toBe(0);
    expect(discountPercent(4000, 4000)).toBe(0);
    expect(discountPercent(4000, 3000)).toBe(0);
    expect(discountPercent(7500, 10000)).toBe(25);
  });
});

describe("text helpers", () => {
  it("pluralises and labels", () => {
    expect(plural(1, "item")).toBe("1 item");
    expect(plural(3, "item")).toBe("3 items");
    expect(plural(2, "piece of stock", "pieces of stock")).toBe("2 pieces of stock");
    expect(titleCase("refund_pending")).toBe("Refund pending");
  });
});
