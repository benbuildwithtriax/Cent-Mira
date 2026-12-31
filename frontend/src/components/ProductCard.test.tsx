import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProductCardData } from "../lib/types";
import { ProductCard } from "./ProductCard";

const add = vi.fn().mockResolvedValue(true);
const toggle = vi.fn().mockResolvedValue(undefined);
let saved = false;

vi.mock("../context/cart", () => ({ useCart: () => ({ add }) }));
vi.mock("../context/wishlist", () => ({ useWishlist: () => ({ has: () => saved, toggle, ids: new Set() }) }));

const product: ProductCardData = {
  id: 4,
  name: "Okpara Trucker Overshirt",
  slug: "okpara-trucker-overshirt",
  subtitle: null,
  price: 5400000,
  compare_at_price: null,
  on_sale: false,
  is_featured: true,
  is_new: true,
  category: { name: "Outerwear", slug: "outerwear" },
  image: null,
  hover_image: null,
  colors: [{ name: "Forest", hex: "#2b4533" }],
  sizes: ["M", "L"],
  quick_variants: [
    { id: 11, size: "M", available: 3 },
    { id: 12, size: "L", available: 0 },
  ],
  in_stock: true,
  total_available: 3,
  rating: { average: 4.5, count: 2 },
} as ProductCardData;

function show(overrides: Partial<ProductCardData> = {}) {
  return render(
    <MemoryRouter>
      <ProductCard product={{ ...product, ...overrides }} />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  add.mockClear();
  toggle.mockClear();
  saved = false;
});

describe("ProductCard", () => {
  it("links to the product and shows its price and category", () => {
    show();
    expect(screen.getByRole("link", { name: "Okpara Trucker Overshirt" })).toHaveAttribute("href", "/products/okpara-trucker-overshirt");
    expect(screen.getByText("₦54,000")).toBeInTheDocument();
    expect(screen.getByText("Outerwear")).toBeInTheDocument();
    expect(screen.getByText("New")).toBeInTheDocument();
  });

  it("adds the chosen size to the bag and disables sold-out sizes", async () => {
    show();
    expect(screen.getByRole("button", { name: /size L, to bag/ })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: /size M, to bag/ }));
    expect(add).toHaveBeenCalledWith(11, 1);
  });

  it("shows the discount on sale items", () => {
    show({ price: 3000000, compare_at_price: 4000000, on_sale: true, is_new: false });
    expect(screen.getByText("−25%")).toBeInTheDocument();
    expect(screen.getByText("₦40,000")).toBeInTheDocument();
  });

  it("marks a piece with no sizes yet as coming soon, not sold out", () => {
    show({ in_stock: false, total_available: 0, sizes: [], quick_variants: [], colors: [] });
    expect(screen.getByText("Coming soon")).toBeInTheDocument();
    expect(screen.queryByText("Sold out")).not.toBeInTheDocument();
    expect(screen.queryByText("Quick add")).not.toBeInTheDocument();
  });

  it("marks sold-out products and offers no quick add", () => {
    show({ in_stock: false, total_available: 0 });
    expect(screen.getByText("Sold out")).toBeInTheDocument();
    expect(screen.queryByText("Quick add")).not.toBeInTheDocument();
  });

  it("toggles the wishlist and reflects the saved state", async () => {
    const { unmount } = show();
    const heart = screen.getByRole("button", { name: /Save Okpara Trucker Overshirt to wishlist/ });
    expect(heart).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(heart);
    expect(toggle).toHaveBeenCalledWith(4);
    unmount();
    saved = true;
    show();
    expect(screen.getByRole("button", { name: /Remove Okpara Trucker Overshirt from wishlist/ })).toHaveAttribute("aria-pressed", "true");
  });
});
