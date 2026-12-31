import { NavLink, useParams, useSearchParams } from "react-router-dom";
import { photo } from "../brandPhotos";
import { Listing } from "../components/catalog/Listing";
import { Figure, FigureRule } from "../components/emblem/Emblem";
import { Img } from "../components/Img";
import { ButtonLink, Crumbs, ErrorState } from "../components/ui";
import { useSite } from "../context/site";
import { useApi, useTitle } from "../lib/hooks";
import type { Category } from "../lib/types";
import NotFound from "./NotFound";
import "../styles/catalog.css";

/** Headline for the unscoped shop, chosen from whichever shortcut brought the visitor here. */
function headline(params: URLSearchParams): { kicker: string; title: [string, string]; blurb: string } {
  const on = (key: string) => params.get(key) === "1" || params.get(key) === "true";
  const q = (params.get("q") || "").trim();
  if (q) return { kicker: "Search", title: ["Results for", `“${q}”`], blurb: "Pieces whose name, description or category match your search." };
  if (on("on_sale")) return { kicker: "Sale", title: ["Marked", "down"], blurb: "Cent Mira pieces at reduced prices." };
  if (on("new") || params.get("sort") === "newest") return { kicker: "New arrivals", title: ["Just", "landed"], blurb: "The newest Cent Mira pieces, latest first." };
  if (params.get("sort") === "best_selling") return { kicker: "Best sellers", title: ["Most", "wanted"], blurb: "The pieces our community comes back for." };
  if (on("featured")) return { kicker: "Featured", title: ["Featured", "pieces"], blurb: "Distinctive pieces from the Cent Mira collection." };
  if (on("in_stock")) return { kicker: "Ready to ship", title: ["In stock", "now"], blurb: "Pieces available to order right now." };
  return { kicker: "Free Lifestyle", title: ["The", "collection"], blurb: "Where individuality meets confidence and every piece tells a story. Filter by size, colour and price to find yours." };
}

function CategoryNav() {
  const { site } = useSite();
  if (!site.categories.length) return null;
  return (
    <nav className="shop-cats" aria-label="Categories">
      <ul>
        <li>
          <NavLink to="/shop" end className="shop-cat">
            All
          </NavLink>
        </li>
        {site.categories.map((category) => (
          <li key={category.id}>
            <NavLink to={`/shop/${category.slug}`} className="shop-cat">
              {category.name}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default function Shop() {
  const { category: slug } = useParams();
  const [params] = useSearchParams();
  const category = useApi<Category>(slug ? `/categories/${slug}` : null);
  const head = headline(params);
  // The photograph belongs to the plain shop only: a search or a filtered view gets straight to its results.
  const plain = !slug && [...params.keys()].length === 0;
  const lead = photo("tee-held-back-print");
  useTitle(slug ? category.data?.name : `${head.title[0]} ${head.title[1]}`);

  if (slug && category.error) {
    return category.error.status === 404 ? <NotFound /> : <ErrorState message={category.error.message} onRetry={category.reload} />;
  }

  return (
    <div className="wrap shop">
      {slug ? (
        <header className="shop-head shop-head--category">
          <div className="shop-head__copy">
            <Crumbs items={[{ label: "Home", to: "/" }, { label: "Shop", to: "/shop" }, { label: category.data?.name || "…" }]} />
            <p className="eyebrow">Category</p>
            <h1 className="display display--l">{category.data?.name || <span className="skeleton shop-head__skeleton" />}</h1>
            {category.data?.description && <p className="lede">{category.data.description}</p>}
          </div>
          {category.data?.image_url && (
            <div className="shop-head__visual" key={category.data.id}>
              <div className="shop-head__disc" aria-hidden="true" />
              <Figure name="right" className="shop-head__figure" draw />
              <Img src={category.data.image_url} alt="" arch eager ratio="4 / 5" sizes="(min-width: 900px) 22vw, 40vw" />
            </div>
          )}
        </header>
      ) : (
        <header className={`shop-head ${plain ? "shop-head--category shop-head--lead" : ""}`}>
          <div className="shop-head__copy">
            <Crumbs items={[{ label: "Home", to: "/" }, { label: "Shop" }]} />
            <p className="eyebrow">{head.kicker}</p>
            <h1 className="display display--l">
              {head.title[0]} <em>{head.title[1]}</em>
            </h1>
            <p className="lede">{head.blurb}</p>
          </div>
          {plain && (
            <div className="shop-head__visual">
              <div className="shop-head__disc" aria-hidden="true" />
              <Figure name="left" className="shop-head__figure" draw />
              <Img image={lead} alt={lead.alt} arch eager ratio="4 / 5" sizes="(min-width: 900px) 22vw, 40vw" />
            </div>
          )}
        </header>
      )}

      <CategoryNav />
      <Listing
        key={slug || "all"}
        category={slug}
        emptyAction={
          <ButtonLink to="/shop" variant="ghost">
            Browse everything
          </ButtonLink>
        }
      />
      <FigureRule name="top" className="shop-rule" />
    </div>
  );
}
