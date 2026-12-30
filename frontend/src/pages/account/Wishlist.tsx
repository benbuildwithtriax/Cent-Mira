import { ProductGrid } from "../../components/ProductCard";
import { ButtonLink, Empty, ErrorState } from "../../components/ui";
import { useWishlist } from "../../context/wishlist";
import { plural } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import type { ProductCardData } from "../../lib/types";

export default function Wishlist() {
  useTitle("Your wishlist");
  const wishlist = useWishlist();
  const { data, loading, error, reload } = useApi<ProductCardData[]>("/account/wishlist");

  if (error) return <ErrorState message={error.message} onRetry={reload} />;
  // Hearts toggled on this page disappear straight away, without a refetch.
  const products = (data ?? []).filter((product) => wishlist.has(product.id));

  return (
    <section aria-labelledby="acct-wishlist">
      <div className="acct-section__head">
        <h2 className="display display--s" id="acct-wishlist">
          Wishlist
        </h2>
        {!loading && products.length > 0 && <p className="muted">{plural(products.length, "piece")}</p>}
      </div>
      {loading && !data ? (
        <ProductGrid products={[]} columns={3} loading count={3} />
      ) : products.length === 0 ? (
        <Empty title="Nothing saved yet" action={<ButtonLink to="/shop">Browse the shop</ButtonLink>}>
          Tap the heart on anything you like and it will wait for you here.
        </Empty>
      ) : (
        <ProductGrid products={products} columns={3} />
      )}
    </section>
  );
}
