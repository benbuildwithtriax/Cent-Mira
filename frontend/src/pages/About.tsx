import { Link } from "react-router-dom";
import { COLOURS, MINDSET, SIGNATURE, TAGLINE } from "../brand";
import { photo, type BrandPhotoName } from "../brandPhotos";
import { Emblem, EmblemPatch, Figure } from "../components/emblem/Emblem";
import { Img } from "../components/Img";
import { Stripes } from "../components/Logo";
import { ButtonLink, Crumbs, Reveal } from "../components/ui";
import { useSite } from "../context/site";
import { useApi, useTitle } from "../lib/hooks";
import { emphasise } from "../lib/text";
import type { HomeData } from "../lib/types";
import "../styles/catalog.css";

/**
 * The four things the Cent Mira lifestyle is inspired by, each in the brand's own words and each
 * with one photograph. The sizes alternate (large, small, wide, large) so the page has a rhythm.
 */
const MINDSETS: {
  title: string;
  text: string;
  photo: BrandPhotoName;
  mobile?: BrandPhotoName;
  inset?: BrandPhotoName;
  ratio: string;
  size: "large" | "small" | "wide";
}[] = [
  { title: "Freedom", text: MINDSET, photo: "duo-white-wall", ratio: "4 / 5", size: "large" },
  { title: "Growth", text: "We believe in becoming more.", photo: "sewing-denim", inset: "beanie-stack", ratio: "4 / 5", size: "small" },
  { title: "Ambition", text: "We are the dreams we pursue.", photo: "denim-set-runway", mobile: "denim-set-runway-tall", ratio: "5 / 4", size: "wide" },
  { title: "Abundance", text: "Creating a life beyond limitations.", photo: "mailers-reclined", ratio: "4 / 5", size: "large" },
];

const FRAMES = (["cream-set-paper-bag", "silver-vest-profile", "shacket-courtyard"] as const).map(photo);

export default function About() {
  useTitle("Our story");
  const { data } = useApi<HomeData>("/home");
  const { site } = useSite();
  const story = data?.story;
  const edits = site.collections.slice(0, 3);
  const poster = photo("campaign-poster");

  return (
    <div className="about">
      <header className="wrap about-hero">
        <Crumbs items={[{ label: "Home", to: "/" }, { label: "Our story" }]} />
        <p className="signature about-hero__signature">{SIGNATURE}</p>
        <h1 className="display display--xl about-hero__title">
          {story ? emphasise(story.headline) : <>We are more than <em>what we wear</em></>}
        </h1>
        <Emblem className="about-hero__emblem" draw />
      </header>

      <section className="wrap about-intro">
        <Reveal className="about-intro__visual" clip>
          <Img
            image={story?.image_url ? undefined : poster}
            src={story?.image_url || undefined}
            alt={story?.image_url ? "" : poster.alt}
            eager
            ratio="5 / 7"
            sizes="(min-width: 900px) 40vw, 92vw"
          />
        </Reveal>
        <div className="about-intro__copy">
          <Reveal>
            <Stripes />
            <p className="about-intro__lead">
              {story?.body ||
                "We are the stories we carry, the dreams we pursue and the freedom we create. Cent Mira is a fashion and lifestyle brand inspired by growth, ambition, self-expression and abundance."}
            </p>
          </Reveal>
          <Reveal>
            <p className="about-intro__sign">Cent Mira — {TAGLINE}</p>
            <ul className="palette" aria-label="The Cent Mira colours">
              {COLOURS.map((colour) => (
                <li key={colour.name}>
                  <span className="palette__chip" style={{ background: colour.hex }} />
                  <em>{colour.name}</em>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      <section className="about-emblem" aria-labelledby="about-emblem-title">
        <div className="wrap about-emblem__grid">
          <EmblemPatch className="about-emblem__patch" draw label="The Cent Mira emblem on its leather label: three figures around the monogram, with the Cent Mira wordmark beneath" />
          <div className="about-emblem__copy">
            <p className="kicker">The emblem</p>
            <h2 id="about-emblem-title" className="display display--l">
              Three figures, <em>one sigil</em>
            </h2>
            <p>The Cent Mira emblem, as it is pressed into our leather label.</p>
            <ul className="triptych" aria-hidden="true">
              {(["left", "top", "right"] as const).map((name) => (
                <li key={name}>
                  <Figure name={name} draw />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {story && story.points.length > 0 && (
        <section className="about-values" aria-labelledby="about-values-title">
          <div className="wrap">
            <h2 id="about-values-title" className="display display--l">
              What every piece <em>carries</em>
            </h2>
            <ol className="about-values__list">
              {story.points.map((point, index) => (
                <Reveal as="li" key={point.title} delay={index * 100}>
                  <span className="about-values__no">{String(index + 1).padStart(2, "0")}</span>
                  <h3>{point.title}</h3>
                  <p>{point.text}</p>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>
      )}

      <section className="wrap story-chapters" aria-labelledby="about-process-title">
        <div className="story-chapters__head">
          <p className="kicker">A lifestyle inspired by</p>
          <h2 id="about-process-title" className="display display--l">
            Freedom has <em>a style</em>
          </h2>
        </div>

      <ol className="chapters">
        {MINDSETS.map((item, index) => {
          const image = photo(item.photo);
          const inset = item.inset ? photo(item.inset) : null;
          return (
            <li key={item.title} className={`chapter chapter--${item.size} ${index % 2 ? "chapter--flip" : ""}`}>
              <Reveal className="chapter__visual" clip>
                <Img
                  image={image}
                  mobile={item.mobile ? photo(item.mobile) : undefined}
                  alt={image.alt}
                  ratio={item.ratio}
                  sizes={item.size === "small" ? "(min-width: 900px) 28vw, 70vw" : "(min-width: 900px) 46vw, 92vw"}
                  className={item.mobile ? "chapter__art" : ""}
                />
                {inset && (
                  <Img image={inset} alt={inset.alt} ratio="3 / 5" sizes="(min-width: 900px) 11vw, 30vw" className="chapter__inset" />
                )}
              </Reveal>
              <Reveal className="chapter__copy" delay={120}>
                <span className="chapter__no" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3 className="display display--m">{item.title}</h3>
                <p>{item.text}</p>
              </Reveal>
            </li>
          );
        })}
      </ol>
      </section>

      <section className="wrap about-edits" aria-labelledby="about-frames-title">
        <h2 id="about-frames-title" className="display display--m">
          Worn <em>out loud</em>
        </h2>
        <ul className="about-edits__grid">
          {FRAMES.map((image, index) => (
            <Reveal as="li" key={image.url} delay={index * 90}>
              <Img image={image} alt={image.alt} ratio="3 / 4" arch={index === 1} sizes="(min-width: 900px) 30vw, 80vw" />
            </Reveal>
          ))}
        </ul>
      </section>

      {edits.length > 0 && (
        <section className="wrap about-edits" aria-labelledby="about-edits-title">
          <h2 id="about-edits-title" className="display display--m">
            See it in the <em>collections</em>
          </h2>
          <ul className="about-edits__grid">
            {edits.map((collection, index) => (
              <Reveal as="li" key={collection.id} delay={index * 90}>
                <Link to={`/collections/${collection.slug}`} className="about-edit">
                  <Img src={collection.image_url} alt="" ratio="3 / 4" arch={index === 1} sizes="(min-width: 900px) 30vw, 80vw" />
                  <span className="about-edit__name">{collection.name}</span>
                  {collection.tagline && <span className="muted">{collection.tagline}</span>}
                </Link>
              </Reveal>
            ))}
          </ul>
        </section>
      )}

      <section className="about-cta">
        <div className="wrap about-cta__inner">
          <Emblem className="about-cta__emblem" />
          <h2 className="display display--l">
            Wear your story. <em>Live your freedom.</em>
          </h2>
          <div className="cluster">
            <ButtonLink to="/shop" variant="light" size="lg">
              Shop collection
            </ButtonLink>
            <ButtonLink to="/help" variant="ghost-light" size="lg">
              Delivery &amp; help
            </ButtonLink>
          </div>
          {site.store.support_email && (
            <p className="about-cta__contact">
              Questions: <a href={`mailto:${site.store.support_email}`}>{site.store.support_email}</a>
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
