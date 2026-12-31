import { Link, useParams } from "react-router-dom";
import { LOOKBOOKS } from "../brand";
import { photo } from "../brandPhotos";
import { Listing } from "../components/catalog/Listing";
import { FigureRule, Watermark } from "../components/emblem/Emblem";
import { Img } from "../components/Img";
import { ButtonLink, Crumbs, ErrorState, Reveal } from "../components/ui";
import { useSite } from "../context/site";
import { plural } from "../lib/format";
import { useApi, useTitle } from "../lib/hooks";
import type { Collection as CollectionData } from "../lib/types";
import NotFound from "./NotFound";
import "../styles/catalog.css";

export default function Collection() {
  const { slug = "" } = useParams();
  const { data, error, reload } = useApi<CollectionData>(`/collections/${slug}`);
  const { site } = useSite();
  useTitle(data?.name);

  if (error) return error.status === 404 ? <NotFound /> : <ErrorState message={error.message} onRetry={reload} />;
  const others = site.collections.filter((item) => item.slug !== slug).slice(0, 4);
  const lookbook = LOOKBOOKS[slug];

  return (
    <>
      <header className="collection-hero">
        <Watermark name="top" className="collection-hero__figure" draw />
        <div className="wrap collection-hero__grid">
          <div className="collection-hero__copy">
            <Crumbs items={[{ label: "Home", to: "/" }, { label: "Collections", to: "/collections" }, { label: data?.name || "…" }]} />
            <p className="eyebrow eyebrow--light">Collection{data ? ` · ${plural(data.product_count || 0, "piece")}` : ""}</p>
            <h1 className="display display--l">{data?.name || <span className="skeleton shop-head__skeleton" />}</h1>
            {data?.tagline && <p className="collection-hero__tagline">{data.tagline}</p>}
            {data?.description && <p className="collection-hero__desc">{data.description}</p>}
          </div>
          <div className="collection-hero__visual" key={data?.id}>
            {data ? (
              <Img src={data.image_url} alt="" eager ratio="4 / 5" sizes="(min-width: 900px) 36vw, 92vw" />
            ) : (
              <div className="skeleton" style={{ aspectRatio: "4 / 5" }} />
            )}
          </div>
        </div>
      </header>

      {lookbook && (
        <section className="wrap lookbook" aria-labelledby="lookbook-title">
          <div className="lookbook__head">
            <h2 id="lookbook-title" className="display display--s">
              {lookbook.title[0]} <em>{lookbook.title[1]}</em>
            </h2>
            <p className="muted">{lookbook.note}</p>
          </div>
          <ul className="lookbook__strip">
            {lookbook.photos.map((name, index) => {
              const image = photo(name);
              return (
                <Reveal as="li" key={name} delay={index * 90} className={index === 0 ? "lookbook__lead" : ""}>
                  <Img
                    image={image}
                    alt={image.alt}
                    ratio="4 / 5"
                    arch={index === 1}
                    sizes={index === 0 ? "(min-width: 900px) 30vw, 70vw" : "(min-width: 900px) 20vw, 52vw"}
                  />
                </Reveal>
              );
            })}
          </ul>
        </section>
      )}

      <div className="wrap shop shop--collection">
        <Listing
          key={slug}
          collection={slug}
          emptyAction={
            <ButtonLink to="/collections" variant="ghost">
              See other collections
            </ButtonLink>
          }
        />

        <FigureRule name="left" className="shop-rule" />

        {others.length > 0 && (
          <nav className="collection-more" aria-labelledby="collection-more-title">
            <h2 id="collection-more-title" className="label muted">
              More edits
            </h2>
            <ul>
              {others.map((item) => (
                <li key={item.id}>
                  <Link to={`/collections/${item.slug}`}>{item.name}</Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </>
  );
}
