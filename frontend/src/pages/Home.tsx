import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { COLLECTION_INTRO, COLOURS, GALLERY, MARQUEE, MINDSET, SIGNATURE, STATS, TAGLINE, VOICES } from "../brand";
import { photo } from "../brandPhotos";
import { Emblem, EmblemPattern, FigureRule, Silhouette, Watermark, type FigureName } from "../components/emblem/Emblem";
import { Icon } from "../components/Icon";
import { Img } from "../components/Img";
import { Logo, Stripes } from "../components/Logo";
import { ProductCard, ProductCardSkeleton, ProductGrid } from "../components/ProductCard";
import { ArrowLink, ButtonLink, ErrorState, Modal, Price, Reveal, Stars } from "../components/ui";
import { useSite } from "../context/site";
import { useToast } from "../context/toast";
import { useApi, useTitle } from "../lib/hooks";
import { emphasise } from "../lib/text";
import type { Category, HomeData, ProductCardData } from "../lib/types";

export { emphasise };

/** The three figures take turns between the phrases. */
const TURNS: FigureName[] = ["left", "top", "right"];

function Marquee() {
  const row = (hidden: boolean) => (
    <ul className="marquee__row" aria-hidden={hidden || undefined}>
      {MARQUEE.map((word, index) => (
        <li key={word}>
          {word}
          <Silhouette name={TURNS[index % 3]} className="marquee__figure" />
        </li>
      ))}
    </ul>
  );
  return (
    <div className="marquee">
      <div className="marquee__track">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}

/** Circular seal of text that turns slowly around the monogram; purely decorative. */
function Seal({ text }: { text: string }) {
  return (
    <div className="seal" aria-hidden="true">
      <svg viewBox="0 0 120 120">
        <defs>
          <path id="seal-circle" d="M60 60m-46 0a46 46 0 1 1 92 0a46 46 0 1 1-92 0" />
        </defs>
        <text>
          <textPath href="#seal-circle" textLength="286" lengthAdjust="spacing">
            {text}
          </textPath>
        </text>
      </svg>
      <Logo variant="monogram" className="seal__core" />
    </div>
  );
}

function Hero({ data }: { data: HomeData }) {
  const { hero } = data;
  const spot = data.featured[0] || data.new_arrivals[0];
  const main = photo("mailers-seated");
  const side = photo("denim-jacket-front");
  return (
    <section className="bhero" aria-labelledby="hero-title">
      <Watermark name="left" className="bhero__figure" draw drift />
      <div className="wrap bhero__grid">
        <div className="bhero__copy">
          <Stripes className="bhero__stripes" />
          <p className="signature bhero__signature">{hero.eyebrow || SIGNATURE}</p>
          <h1 id="hero-title" className="display bhero__title">
            {emphasise(hero.headline)}
          </h1>
          <p className="bhero__lede">{hero.subheadline}</p>
          <div className="cluster bhero__actions">
            <ButtonLink to={hero.cta_href} variant="light" size="lg">
              {hero.cta_label} <Icon name="arrow" size="sm" />
            </ButtonLink>
            {hero.secondary_label && (
              <ArrowLink to={hero.secondary_href} className="bhero__second">
                {hero.secondary_label}
              </ArrowLink>
            )}
          </div>
        </div>

        <div className="bhero__visual">
          <Img
            image={hero.image_url ? undefined : main}
            src={hero.image_url || undefined}
            alt={hero.image_alt || main.alt}
            arch
            eager
            ratio="4 / 5.3"
            sizes="(min-width: 900px) 38vw, 88vw"
            className="bhero__image"
          />
          <Img image={side} alt={side.alt} ratio="4 / 5" sizes="(min-width: 900px) 15vw, 34vw" className="bhero__side" eager />
          <Seal text="Wear your story • Live your freedom • " />
          <p className="bhero__vertical signature" aria-hidden="true">
            {SIGNATURE}
          </p>
        </div>
      </div>
      <div className="wrap bhero__bar">
        <p className="bhero__note">
          <Icon name="truck" size="sm" /> Delivering to every state in Nigeria
        </p>
        {spot && (
          <Link to={`/products/${spot.slug}`} className="bhero__spot">
            <Img image={spot.image} alt="" ratio="1 / 1" sizes="96px" />
            <span className="bhero__spot-text">
              <span className="label muted">In the collection</span>
              <span className="bhero__spot-name">{spot.name}</span>
              <Price price={spot.price} compareAt={spot.compare_at_price} />
            </span>
            <Icon name="arrow" size="sm" />
          </Link>
        )}
        <a href="#collection" className="bhero__note bhero__scroll">
          The collection <Icon name="arrow" size="sm" className="bhero__down" />
        </a>
      </div>
    </section>
  );
}

function SectionHead({ no, kicker, title, action }: { no: string; kicker: string; title: ReactNode; action?: ReactNode }) {
  return (
    <Reveal className="section-head">
      <div>
        <p className="kicker">
          <span className="kicker__no">N°{no}</span> {kicker}
        </p>
        <h2 className="display display--l">{title}</h2>
      </div>
      {action}
    </Reveal>
  );
}

function Rail({ products, loading }: { products: ProductCardData[]; loading?: boolean }) {
  const scroller = useRef<HTMLUListElement | null>(null);
  const move = (direction: number) => {
    const node = scroller.current;
    if (node) node.scrollBy({ left: direction * node.clientWidth * 0.8, behavior: "smooth" });
  };
  return (
    <div className="rail">
      <ul className="rail__track" ref={scroller} aria-label="New arrivals">
        {loading
          ? Array.from({ length: 5 }, (_, index) => (
              <li key={index} className="rail__item">
                <ProductCardSkeleton />
              </li>
            ))
          : products.map((product, index) => (
              <li key={product.id} className="rail__item">
                <span className="rail__index" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <ProductCard product={product} sizes="(min-width: 900px) 24vw, 68vw" />
              </li>
            ))}
      </ul>
      <div className="rail__controls hide-mobile">
        <button type="button" className="rail__btn" onClick={() => move(-1)} aria-label="Scroll new arrivals back">
          <Icon name="arrow" className="flip" />
        </button>
        <button type="button" className="rail__btn" onClick={() => move(1)} aria-label="Scroll new arrivals forward">
          <Icon name="arrow" />
        </button>
      </div>
    </div>
  );
}

function Collections({ data, no }: { data: HomeData; no: string }) {
  if (!data.collections.length) return null;
  return (
    <section className="section edits" aria-labelledby="edits-title">
      <div className="wrap">
        <SectionHead
          no={no}
          kicker="Featured collections"
          title={
            <span id="edits-title">
              The <em>edits</em>
            </span>
          }
          action={<ArrowLink to="/collections">All collections</ArrowLink>}
        />
        <ul className="edits__grid">
          {data.collections.map((collection, index) => (
            <Reveal as="li" key={collection.id} className={`edit edit--${index + 1}`} delay={index * 90}>
              <Link to={`/collections/${collection.slug}`} className="edit__link">
                <Img
                  src={collection.image_url}
                  alt=""
                  arch={index === 3}
                  ratio={["3 / 4", "5 / 4", "1 / 1", "3 / 4"][index % 4]}
                  sizes="(min-width: 900px) 40vw, 92vw"
                />
                <div className="edit__text">
                  <p className="kicker">
                    <span className="kicker__no">N°{String(index + 1).padStart(2, "0")}</span>
                    {collection.product_count ? `${collection.product_count} pieces` : "Collection"}
                  </p>
                  <h3 className="display display--m edit__name">{collection.name}</h3>
                  <p className="edit__tagline">{collection.tagline}</p>
                </div>
              </Link>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Campaign({ data }: { data: HomeData }) {
  const { campaign } = data;
  const toast = useToast();
  if (!campaign.enabled) return null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(campaign.coupon_code);
      toast.success(`Code ${campaign.coupon_code} copied. Paste it at checkout.`);
    } catch {
      toast.toast(`Your code is ${campaign.coupon_code}.`);
    }
  }

  return (
    <section className="campaign" aria-labelledby="campaign-title">
      <Watermark name="right" className="campaign__figure" solid />
      <div className="wrap campaign__grid">
        <Reveal className="campaign__copy">
          <p className="eyebrow campaign__eyebrow">{campaign.eyebrow}</p>
          <h2 id="campaign-title" className="display display--l">
            {emphasise(campaign.headline)}
          </h2>
          <p className="campaign__body">{campaign.body}</p>
          {campaign.coupon_code && (
            <button type="button" className="ticket" onClick={copy} aria-label={`Copy discount code ${campaign.coupon_code}`}>
              <span className="ticket__label">Your code</span>
              <span className="ticket__code">{campaign.coupon_code}</span>
              <span className="ticket__copy">
                <Icon name="copy" size="sm" /> Tap to copy
              </span>
            </button>
          )}
          <div>
            <ButtonLink to={campaign.cta_href} variant="light" size="lg">
              {campaign.cta_label} <Icon name="arrow" size="sm" />
            </ButtonLink>
          </div>
        </Reveal>
        <Reveal className="campaign__visual" clip>
          <div className="campaign__halo" aria-hidden="true" />
          <Img src={campaign.image_url} alt="" arch ratio="4 / 5" sizes="(min-width: 900px) 32vw, 80vw" />
        </Reveal>
      </div>
    </section>
  );
}

const TABS = [
  { key: "trending", label: "Trending now" },
  { key: "best_sellers", label: "Best sellers" },
  { key: "featured", label: "Staff picks" },
] as const;

function Favourites({ data, no }: { data: HomeData; no: string }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("trending");
  const products = data[tab].slice(0, 8);
  return (
    <section className="section" aria-labelledby="favourites-title">
      <div className="wrap">
        <SectionHead
          no={no}
          kicker="What everyone is wearing"
          title={
            <span id="favourites-title">
              Most <em>wanted</em>
            </span>
          }
        />
        <div className="tabs" role="tablist" aria-label="Product lists">
          {TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              id={`tab-${item.key}`}
              className="tab"
              aria-selected={tab === item.key}
              aria-controls="favourites-panel"
              onClick={() => setTab(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div id="favourites-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} key={tab} className="page-enter favourites__panel">
          <ProductGrid products={products} columns={4} />
        </div>
        <div className="center" style={{ marginTop: "3rem" }}>
          <ButtonLink to="/shop" variant="ghost" size="lg">
            Shop everything
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}

/** Big type index of categories. On desktop, a photo follows the pointer across the list. */
function CategoryIndex({ categories, no }: { categories: Category[]; no: string }) {
  const [active, setActive] = useState<number | null>(null);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const list = useRef<HTMLDivElement | null>(null);
  if (!categories.length) return null;

  function track(event: MouseEvent) {
    const box = list.current?.getBoundingClientRect();
    if (box) setPosition({ x: event.clientX - box.left, y: event.clientY - box.top });
  }

  const shown = active !== null ? categories[active] : null;
  return (
    <section className="section index" aria-labelledby="index-title">
      <div className="wrap">
        <SectionHead
          no={no}
          kicker="Shop by category"
          title={
            <span id="index-title">
              The whole <em>wardrobe</em>
            </span>
          }
        />
        <div className="index__list" ref={list} onMouseMove={track} onMouseLeave={() => setActive(null)}>
          <ul>
            {categories.map((category, index) => (
              <li key={category.id}>
                <Link to={`/shop/${category.slug}`} className="index__row" onMouseEnter={() => setActive(index)} onFocus={() => setActive(index)}>
                  <span className="index__no">{String(index + 1).padStart(2, "0")}</span>
                  <span className="index__name">{category.name}</span>
                  <span className="index__thumb hide-desktop">
                    <Img src={category.image_url} alt="" ratio="1 / 1" sizes="72px" />
                  </span>
                  <span className="index__desc hide-mobile">{category.description}</span>
                  <Icon name="arrow" className="index__arrow" />
                </Link>
              </li>
            ))}
          </ul>
          <div
            className={`index__float hide-mobile ${shown ? "is-on" : ""}`}
            style={{ "--x": `${position.x}px`, "--y": `${position.y}px` } as CSSProperties}
            aria-hidden="true"
          >
            {shown && <Img key={shown.id} src={shown.image_url} alt="" ratio="3 / 4" sizes="260px" arch />}
          </div>
        </div>
      </div>
    </section>
  );
}

function Reviews({ data, no }: { data: HomeData; no: string }) {
  if (!data.reviews.length) return null;
  return (
    <section className="section voices" aria-labelledby="voices-title">
      <div className="wrap">
        <SectionHead
          no={no}
          kicker="Verified reviews"
          title={
            <span id="voices-title">
              Worn &amp; <em>reviewed</em>
            </span>
          }
        />
        <ul className="voices__grid">
          {data.reviews.slice(0, 3).map((review, index) => (
            <Reveal as="li" key={review.id} className="voice" delay={index * 100}>
              <span className="voice__mark" aria-hidden="true">
                “
              </span>
              <Stars value={review.rating} />
              <blockquote>
                {review.title && <p className="voice__title">{review.title}</p>}
                <p>{review.body}</p>
              </blockquote>
              <p className="voice__by">
                <strong>{review.author}</strong>
                {review.is_verified && <span className="pill pill--good">Verified buyer</span>}
              </p>
              {review.product && (
                <Link to={`/products/${review.product.slug}`} className="link voice__product">
                  on the {review.product.name}
                </Link>
              )}
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}


/** "We are more than / what we wear": the two panels of the brand artwork, with the founder's words beside them. */
function Manifesto({ data, no }: { data: HomeData; no: string }) {
  const { story } = data;
  const [first, second = ""] = story.headline.split("*");
  return (
    <section className="manifesto" aria-labelledby="story-title">
      <Watermark name="top" className="manifesto__figure" draw />
      <div className="wrap manifesto__grid">
        <h2 id="story-title" className="manifesto__panels">
          <Reveal as="div" className="manifesto__panel manifesto__panel--clay">
            <Stripes />
            <span className="display">{first.trim()}</span>
          </Reveal>
          <Reveal as="div" className="manifesto__panel manifesto__panel--green" delay={140}>
            <Stripes />
            <span className="display">{second.trim()}</span>
          </Reveal>
        </h2>
        <Reveal className="manifesto__copy" delay={220}>
          <p className="kicker">
            <span className="kicker__no">N°{no}</span> {story.eyebrow}
          </p>
          <p className="manifesto__body">{story.body}</p>
          <p className="manifesto__sign">Cent Mira — {TAGLINE}</p>
          <ul className="palette" aria-label="The Cent Mira colours">
            {COLOURS.map((colour) => (
              <li key={colour.name}>
                <span className="palette__chip" style={{ background: colour.hex }} />
                <em>{colour.name}</em>
              </li>
            ))}
          </ul>
          <ArrowLink to="/about">Read our story</ArrowLink>
        </Reveal>
      </div>
    </section>
  );
}

/** The collection: the founder's introduction, then the pieces themselves. */
function Looks({ data, no }: { data: HomeData; no: string }) {
  const seen = new Set<number>();
  const products = [...data.featured, ...data.new_arrivals].filter((item) => !seen.has(item.id) && seen.add(item.id));
  const lookbook = (["look-01-front", "look-02", "look-01-back"] as const).map(photo);
  return (
    <section id="collection" className="section looks" aria-labelledby="looks-title">
      <div className="wrap">
        <div className="looks__head">
          <Reveal>
            <p className="kicker">
              <span className="kicker__no">N°{no}</span> The collection
            </p>
            <h2 id="looks-title" className="display display--l">
              Freedom has <em>a style</em>
            </h2>
          </Reveal>
          <Reveal className="looks__intro" delay={120}>
            <p>{COLLECTION_INTRO}</p>
            <ButtonLink to="/shop" size="lg">
              View collection <Icon name="arrow" size="sm" />
            </ButtonLink>
          </Reveal>
        </div>
      </div>
      {products.length > 4 ? (
        <Rail products={products} />
      ) : products.length ? (
        <div className="wrap">
          <ul className={`looks__grid looks__grid--${products.length}`}>
            {products.map((product, index) => (
              <Reveal as="li" key={product.id} delay={index * 110} className="looks__item">
                <ProductCard product={product} sizes="(min-width: 900px) 30vw, 88vw" />
              </Reveal>
            ))}
          </ul>
        </div>
      ) : (
        <div className="wrap">
          <ul className="looks__grid looks__grid--3">
            {lookbook.map((image, index) => (
              <Reveal as="li" key={image.url} delay={index * 110} className="looks__item">
                <Link to="/shop" className="looks__still" aria-label="View the collection">
                  <Img image={image} alt={image.alt} ratio="4 / 5" sizes="(min-width: 900px) 30vw, 88vw" />
                </Link>
              </Reveal>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** Counts up to its value the first time it scrolls into view. */
function Counter({ value, suffix }: { value: number; suffix: string }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const node = ref.current;
    const still = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!node || still || typeof IntersectionObserver === "undefined") return;
    setShown(0);
    let frame = 0;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        const started = performance.now();
        const tick = (now: number) => {
          const progress = Math.min(1, (now - started) / 1400);
          setShown(Math.round(value * (1 - Math.pow(1 - progress, 3))));
          if (progress < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);
  return (
    <span ref={ref} className="stats__value">
      <span aria-hidden="true">
        {shown}
        {suffix}
      </span>
      <span className="sr-only">
        {value}
        {suffix}
      </span>
    </span>
  );
}

function Stats() {
  return (
    <section className="stats" aria-label="Cent Mira in numbers">
      <EmblemPattern />
      <ul className="wrap stats__grid">
        {STATS.map((stat, index) => (
          <Reveal as="li" key={stat.label} delay={index * 90}>
            <Counter value={stat.value} suffix={stat.suffix} />
            <span className="stats__label">{stat.label}</span>
          </Reveal>
        ))}
      </ul>
    </section>
  );
}

function Gallery({ no }: { no: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const current = open === null ? null : GALLERY[open];
  const step = (by: number) => setOpen((index) => (index === null ? index : (index + by + GALLERY.length) % GALLERY.length));

  useEffect(() => {
    if (open === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") step(1);
      if (event.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <section className="section gallery" aria-labelledby="gallery-title">
      <div className="wrap">
        <SectionHead
          no={no}
          kicker="Our gallery"
          title={
            <span id="gallery-title">
              Worn <em>out loud</em>
            </span>
          }
          action={<p className="gallery__note">Studio, street and runway. Tap a frame to open it.</p>}
        />
      </div>
      <ul className="gallery__strip">
        {GALLERY.map((item, index) => {
          const image = photo(item.photo);
          return (
            <Reveal as="li" key={item.photo} className={`gallery__item gallery__item--${item.shape}`} delay={(index % 4) * 80}>
              <button type="button" className="gallery__btn" onClick={() => setOpen(index)} aria-label={`Open photo: ${image.alt}`}>
                <Img image={image} alt={image.alt} ratio={item.shape === "square" ? "1 / 1" : "3 / 4"} sizes="(min-width: 900px) 24vw, 62vw" />
                <span className="gallery__tag">
                  <span>{String(index + 1).padStart(2, "0")}</span> {item.tag}
                </span>
              </button>
            </Reveal>
          );
        })}
      </ul>
      <Modal open={current !== null} onClose={() => setOpen(null)} title={current ? current.tag : ""} width={760}>
        {current && (
          <div className="lightbox">
            <img
              key={current.photo}
              src={photo(current.photo).url}
              srcSet={Object.entries(photo(current.photo).sizes).map(([width, url]) => `${url} ${width}w`).join(", ")}
              sizes="(min-width: 800px) 720px, 92vw"
              alt={photo(current.photo).alt}
            />
            <div className="lightbox__nav">
              <button type="button" className="rail__btn" onClick={() => step(-1)} aria-label="Previous photo">
                <Icon name="arrow" className="flip" />
              </button>
              <span className="label">
                {String((open ?? 0) + 1).padStart(2, "0")} / {String(GALLERY.length).padStart(2, "0")}
              </span>
              <button type="button" className="rail__btn" onClick={() => step(1)} aria-label="Next photo" data-autofocus>
                <Icon name="arrow" />
              </button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}

function Voices({ no }: { no: string }) {
  return (
    <section className="section voices2" aria-labelledby="voices2-title">
      <div className="wrap">
        <SectionHead
          no={no}
          kicker="The community"
          title={
            <span id="voices2-title">
              What people <em>are saying!</em>
            </span>
          }
        />
        <ul className="voices2__grid">
          {VOICES.map((voice, index) => (
            <Reveal as="li" key={voice.name} className={`voice2 voice2--${index % 2 ? "green" : "clay"}`} delay={index * 120}>
              <blockquote>
                <p className="voice2__quote">“{voice.quote}”</p>
              </blockquote>
              <p className="voice2__meaning">
                <span className="label">What they’re really saying</span>
                {voice.meaning}
              </p>
              <p className="voice2__name">{voice.name}</p>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

/**
 * One large photograph and one small one, with a single line from the brand's own story.
 * The only full editorial statement on the page, so it is given room.
 */
function Spread({ no }: { no: string }) {
  const lead = photo("bags-portrait");
  const small = photo("satin-bags-pair");
  return (
    <section className="spread" aria-labelledby="spread-title">
      <div className="wrap spread__grid">
        <Reveal className="spread__lead" clip>
          <Img image={lead} alt={lead.alt} ratio="6 / 7" sizes="(min-width: 900px) 52vw, 92vw" />
        </Reveal>
        <div className="spread__side">
          <Reveal>
            <p className="kicker">
              <span className="kicker__no">N°{no}</span> The lifestyle
            </p>
            <h2 id="spread-title" className="display display--m spread__title">
              Every individual has a story <em>worth expressing.</em>
            </h2>
          </Reveal>
          <Reveal as="figure" className="spread__small" delay={140}>
            <Img image={small} alt={small.alt} ratio="1 / 1" sizes="(min-width: 900px) 18vw, 44vw" />
            <figcaption>Earthly green and Growth clay: the two Cent Mira colours, carried.</figcaption>
          </Reveal>
          <ArrowLink to="/collections">See the collections</ArrowLink>
        </div>
      </div>
    </section>
  );
}

/** Cent Mira ships across the whole country: every state scrolls past. */
function Nationwide({ states, no }: { states: string[]; no: string }) {
  const half = Math.ceil(states.length / 2);
  const rows = [states.slice(0, half), states.slice(half)];
  const parcel = photo("singlet-with-mailer");
  return (
    <section className="nation" aria-labelledby="nation-title">
      <div className="wrap nation__head">
        <Reveal>
          <p className="kicker">
            <span className="kicker__no">N°{no}</span> Nationwide
          </p>
          <h2 id="nation-title" className="display display--l">
            Style without <em>boundaries.</em>
          </h2>
        </Reveal>
        <Reveal className="nation__parcel" delay={80} clip>
          <Img image={parcel} alt={parcel.alt} ratio="4 / 5" sizes="(min-width: 900px) 16vw, 42vw" />
        </Reveal>
        <Reveal className="nation__copy" delay={120}>
          <p>
            Cent Mira is a Nigerian brand, for everyone in Nigeria. Kano or Calabar, Jos or Lagos, Enugu or Abuja: the
            collection comes to you.
          </p>
          <ArrowLink to="/help#delivery">How delivery works</ArrowLink>
        </Reveal>
      </div>
      {states.length > 0 && (
        <div className="nation__rows">
          <p className="sr-only">We deliver to every state in Nigeria: {states.join(", ")}.</p>
          {rows.map((row, index) => (
            <div key={index} className={`nation__row ${index ? "nation__row--back" : ""}`} aria-hidden="true">
              <ul>
                {[...row, ...row].map((state, position) => (
                  <li key={`${state}-${position}`}>{state}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Closing() {
  const image = photo("beanie-portrait");
  return (
    <section className="closing" aria-labelledby="closing-title">
      <div className="wrap closing__grid">
        <Reveal className="closing__visual" clip>
          <Img image={image} alt={image.alt} ratio="2 / 3" sizes="(min-width: 900px) 30vw, 80vw" />
        </Reveal>
        <Reveal className="closing__copy" delay={120}>
          <Emblem className="closing__emblem" draw />
          <h2 id="closing-title" className="display closing__title">
            {MINDSET}
          </h2>
          <p className="signature">{SIGNATURE}</p>
          <div className="cluster">
            <ButtonLink to="/shop" variant="light" size="lg">
              Explore collection <Icon name="arrow" size="sm" />
            </ButtonLink>
            <ArrowLink to="/collections" className="bhero__second">
              All collections
            </ArrowLink>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

const PROMISES = [
  { icon: "truck", title: "Nationwide delivery", text: "We deliver to every state in Nigeria." },
  { icon: "heart", title: "Personalised care", text: "Every order is looked after by a real person." },
  { icon: "lock", title: "Secure payment", text: "Cards, bank transfer and USSD through Paystack." },
  { icon: "box", title: "Order tracking", text: "Follow your order from payment to your door." },
];

export default function Home() {
  useTitle("Cent Mira | Contemporary Nigerian Fashion");
  const { data, loading, error, reload } = useApi<HomeData>("/home");
  const { site } = useSite();

  if (error) return <ErrorState message={error.message} onRetry={reload} />;
  if (loading || !data) {
    return (
      <div className="bhero bhero--loading" aria-busy="true">
        <Logo variant="monogram" className="bhero__loader" label="Loading Cent Mira" />
      </div>
    );
  }

  const total = new Set([...data.new_arrivals, ...data.featured, ...data.trending, ...data.best_sellers].map((item) => item.id)).size;

  // One collection or a couple of categories is already covered by the collection section above,
  // so those sections only appear once there is enough to browse.
  const showCollections = data.collections.length > 1;
  const showCategories = site.categories.length > 2;
  let count = 0;
  const next = () => String(++count).padStart(2, "0");

  return (
    <>
      <Hero data={data} />
      <Marquee />
      <Looks data={data} no={next()} />
      <Manifesto data={data} no={next()} />
      <Gallery no={next()} />
      {showCollections && <Collections data={data} no={next()} />}
      <Campaign data={data} />
      {total > 4 && <Favourites data={data} no={next()} />}
      {showCategories && <CategoryIndex categories={site.categories} no={next()} />}
      <FigureRule name="top" className="home-rule" />
      <Voices no={next()} />
      <Spread no={next()} />
      <Stats />
      {data.reviews.length > 0 && <Reviews data={data} no={next()} />}
      <Nationwide states={site.states} no={next()} />
      <Closing />

      <section className="promises" aria-label="Why shop with Cent Mira">
        <ul className="wrap promises__grid">
          {PROMISES.map((promise) => (
            <li key={promise.title}>
              <Icon name={promise.icon} />
              <div>
                <h3>{promise.title}</h3>
                <p>{promise.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
