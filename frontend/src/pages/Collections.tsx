import { Link } from "react-router-dom";
import { Figure } from "../components/emblem/Emblem";
import { Icon } from "../components/Icon";
import { Img } from "../components/Img";
import { Crumbs, Empty, ErrorState, Reveal } from "../components/ui";
import { plural } from "../lib/format";
import { useApi, useTitle } from "../lib/hooks";
import type { Collection } from "../lib/types";
import "../styles/catalog.css";

export default function Collections() {
  useTitle("Collections");
  const { data, loading, error, reload } = useApi<Collection[]>("/collections");

  return (
    <div className="wrap collections">
      <header className="shop-head">
        <Crumbs items={[{ label: "Home", to: "/" }, { label: "Collections" }]} />
        <p className="eyebrow">Collections</p>
        <h1 className="display display--l">
          The <em>edits</em>
        </h1>
        <p className="lede">Every collection carries an identity. Find the one that tells your story.</p>
        <div className="collections__figures" aria-hidden="true">
          <Figure name="left" draw />
          <Figure name="top" draw />
          <Figure name="right" draw />
        </div>
      </header>

      {error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : loading || !data ? (
        <div className="collections__list" aria-busy="true">
          {[0, 1].map((index) => (
            <div key={index} className="skeleton" style={{ height: "50vh" }} />
          ))}
        </div>
      ) : data.length === 0 ? (
        <Empty title="No collections yet">New collections are on the way. Check back soon.</Empty>
      ) : (
        <ol className="collections__list">
          {data.map((collection, index) => (
            <li key={collection.id} className={`collections__item ${index % 2 ? "collections__item--flip" : ""}`}>
              <Link to={`/collections/${collection.slug}`} className="collections__link">
                <Reveal className="collections__visual" clip>
                  <Img
                    src={collection.image_url}
                    alt=""
                    ratio={index % 3 === 0 ? "4 / 5" : index % 3 === 1 ? "5 / 4" : "1 / 1"}
                    arch={index % 3 === 2}
                    eager={index === 0}
                    sizes="(min-width: 900px) 48vw, 92vw"
                  />
                </Reveal>
                <Reveal className="collections__copy">
                  <span className="collections__no" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <p className="label muted">{plural(collection.product_count || 0, "piece")}</p>
                  <h2 className="display display--m collections__name">{collection.name}</h2>
                  {collection.tagline && <p className="collections__tagline">{collection.tagline}</p>}
                  {collection.description && <p className="collections__desc">{collection.description}</p>}
                  <span className="arrow-link">
                    Shop the edit <Icon name="arrow" size="sm" />
                  </span>
                </Reveal>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
