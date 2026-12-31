import { useState } from "react";
import { Link } from "react-router-dom";
import { useCart } from "../context/cart";
import { useWishlist } from "../context/wishlist";
import { discountPercent } from "../lib/format";
import type { ProductCardData } from "../lib/types";
import { Icon } from "./Icon";
import { Img } from "./Img";
import { Price } from "./ui";

/** Touch devices never see the hover photo, so they never download it. */
const CAN_HOVER = typeof window !== "undefined" && !!window.matchMedia?.("(hover: hover)").matches;

interface Props {
  product: ProductCardData;
  sizes?: string;
  eager?: boolean;
  ratio?: string;
}

export function ProductCard({ product, sizes = "(min-width: 1100px) 25vw, (min-width: 700px) 33vw, 50vw", eager, ratio }: Props) {
  const { add } = useCart();
  const wishlist = useWishlist();
  const [adding, setAdding] = useState<number | null>(null);
  const saved = wishlist.has(product.id);
  const off = discountPercent(product.price, product.compare_at_price);
  const quick = product.quick_variants;

  async function quickAdd(variantId: number) {
    setAdding(variantId);
    await add(variantId, 1);
    setAdding(null);
  }

  return (
    <article className="product-card">
      <div className="product-card__media">
        <Img image={product.image} alt={product.image?.alt || product.name} sizes={sizes} eager={eager} ratio={ratio} />
        {CAN_HOVER && product.hover_image && (
          <Img image={product.hover_image} alt="" sizes={sizes} className="product-card__hover" />
        )}
        <div className="product-card__tags">
          {product.sizes.length === 0 ? (
            // No sizes have been set up yet: the piece is on show but not open for orders.
            <span className="tag tag--new">Coming soon</span>
          ) : !product.in_stock ? (
            <span className="tag tag--out">Sold out</span>
          ) : (
            <>
              {off > 0 && <span className="tag tag--sale">−{off}%</span>}
              {product.is_new && <span className="tag tag--new">New</span>}
            </>
          )}
        </div>
        <button
          type="button"
          className="product-card__wish"
          aria-pressed={saved}
          aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          onClick={() => void wishlist.toggle(product.id)}
        >
          <Icon name="heart" />
        </button>
        {product.in_stock && (
          <div className="product-card__quick">
            {quick.length > 0 ? (
              <>
                <p className="product-card__quick-label">Quick add</p>
                <div className="product-card__sizes">
                  {quick.map((variant) => (
                    <button
                      key={variant.id}
                      type="button"
                      className="product-card__size"
                      disabled={variant.available <= 0 || adding !== null}
                      aria-label={`Add ${product.name}, size ${variant.size}, to bag`}
                      onClick={() => void quickAdd(variant.id)}
                    >
                      {adding === variant.id ? "…" : variant.size}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <Link to={`/products/${product.slug}`} className="product-card__quick-label" style={{ margin: 0, display: "block" }}>
                {product.colors.length} colours — choose options →
              </Link>
            )}
          </div>
        )}
      </div>
      <div className="product-card__body">
        <h3 className="product-card__name">
          <Link to={`/products/${product.slug}`}>{product.name}</Link>
        </h3>
        <p className="product-card__price">
          <Price price={product.price} compareAt={product.compare_at_price} />
        </p>
        <p className="product-card__meta">{product.category?.name || product.subtitle}</p>
        {product.colors.length > 0 && (
          <div className="swatches" aria-label={`Colours: ${product.colors.map((c) => c.name).join(", ")}`}>
            {product.colors.slice(0, 4).map((color) => (
              <span key={color.name} className="swatch-dot" style={{ background: color.hex }} title={color.name} />
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="skeleton skeleton--media" />
      <div className="skeleton skeleton--line" style={{ width: "70%" }} />
      <div className="skeleton skeleton--line" style={{ width: "40%" }} />
    </div>
  );
}

export function ProductGrid({ products, columns = 4, loading, count = 8 }: {
  products: ProductCardData[] | null;
  columns?: 3 | 4;
  loading?: boolean;
  count?: number;
}) {
  return (
    <div className={`product-grid ${columns === 4 ? "product-grid--4" : ""}`}>
      {loading || !products
        ? Array.from({ length: count }, (_, index) => <ProductCardSkeleton key={index} />)
        : products.map((product, index) => <ProductCard key={product.id} product={product} eager={index < 4} />)}
    </div>
  );
}
