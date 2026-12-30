import { useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Icon } from "../components/Icon";
import { Img } from "../components/Img";
import { ProductCard, ProductCardSkeleton, ProductGrid } from "../components/ProductCard";
import { ArrowLink, ButtonLink, ErrorState, Price, Reveal, Stars } from "../components/ui";
import { useSite } from "../context/site";
import { useToast } from "../context/toast";
import { useApi } from "../lib/hooks";
import type { Category, HomeData, ProductCardData } from "../lib/types";

/** Editors mark italics with asterisks: "Clothes with *dirt* under their nails." */
export function emphasise(text: string): ReactNode[] {
  return text.split("*").map((part, index) => (index % 2 ? <em key={index}>{part}</em> : part));
}

const MARQUEE = ["Earth-dyed", "Small runs", "Made in Lagos", "Worn hard", "Kept long", "No fast fashion"];

function Marquee() {
  const row = (hidden: boolean) => (
    <ul className="marquee__row" aria-hidden={hidden || undefined}>
      {MARQUEE.map((word) => (
        <li key={word}>
          {word}
          <span className="marquee__star" aria-hidden="true">
            ✺
          </span>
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

/** Circular "stamp" of text that turns slowly; purely decorative. */
function Stamp({ text }: { text: string }) {
  return (
    <div className="stamp" aria-hidden="true">
      <svg viewBox="0 0 120 120">
        <defs>
          <path id="stamp-circle" d="M60 60m-46 0a46 46 0 1 1 92 0a46 46 0 1 1-92 0" />
        </defs>
        <text>
          <textPath href="#stamp-circle" textLength="286" lengthAdjust="spacing">
            {text}
          </textPath>
        </text>
      </svg>
      <span className="stamp__core">CM</span>
    </div>
  );
}

function Hero({ data }: { data: HomeData }) {
  const { hero } = data;
  const spot = data.featured[0] || data.new_arrivals[0];
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="wrap hero__grid">
        <div className="hero__copy">
          <p className="eyebrow hero__eyebrow">{hero.eyebrow}</p>
          <h1 id="hero-title" className="display display--xl hero__title">
            {emphasise(hero.headline)}
          </h1>
          <p className="lede hero__lede">{hero.subheadline}</p>
          <div className="cluster hero__actions">
            <ButtonLink to={hero.cta_href} size="lg">
              {hero.cta_label} <Icon name="arrow" size="sm" />
            </ButtonLink>
            {hero.secondary_label && <ArrowLink to={hero.secondary_href}>{hero.secondary_label}</ArrowLink>}
          </div>
        </div>

        <div className="hero__visual">
          <div className="hero__disc" aria-hidden="true" />
          <Img
            src={hero.image_url}
            alt={hero.image_alt || "Cent Mira campaign image"}
            arch
            eager
            ratio="4 / 5.2"
            sizes="(min-width: 900px) 42vw, 92vw"
            className="hero__image"
          />
          <Stamp text="New season • Made in Lagos • Small runs • " />
          {spot && (
            <Link to={`/products/${spot.slug}`} className="hero__spot">
              <Img image={spot.image} alt="" ratio="1 / 1" sizes="96px" />
              <span className="hero__spot-text">
                <span className="label muted">In the picture</span>
                <span className="hero__spot-name">{spot.name}</span>
                <Price price={spot.price} compareAt={spot.compare_at_price} />
              </span>
              <Icon name="arrow" size="sm" />
            </Link>
          )}
          <p className="hero__vertical" aria-hidden="true">
            N°01 — {hero.eyebrow}
          </p>
        </div>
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

function Collections({ data }: { data: HomeData }) {
  if (!data.collections.length) return null;
  return (
    <section className="section edits" aria-labelledby="edits-title">
      <div className="wrap">
        <SectionHead
          no="02"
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

function Favourites({ data }: { data: HomeData }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("trending");
  const products = data[tab].slice(0, 8);
  return (
    <section className="section" aria-labelledby="favourites-title">
      <div className="wrap">
        <SectionHead
          no="03"
          kicker="What everyone is wearing"
          title={
            <span id="favourites-title">
              Loved <em>loudly</em>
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

function Story({ data }: { data: HomeData }) {
  const { story } = data;
  return (
    <section className="story" aria-labelledby="story-title">
      <div className="wrap story__grid">
        <Reveal className="story__visual" clip>
          <Img src={story.image_url} alt="" ratio="4 / 5" sizes="(min-width: 900px) 40vw, 92vw" />
        </Reveal>
        <div className="story__copy">
          <Reveal>
            <p className="eyebrow eyebrow--light">{story.eyebrow}</p>
            <h2 id="story-title" className="display display--l">
              {emphasise(story.headline)}
            </h2>
            <p className="story__body">{story.body}</p>
          </Reveal>
          <ol className="story__points">
            {story.points.map((point, index) => (
              <Reveal as="li" key={point.title} delay={index * 110}>
                <span className="story__no">{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <h3>{point.title}</h3>
                  <p>{point.text}</p>
                </div>
              </Reveal>
            ))}
          </ol>
          <Reveal>
            <ButtonLink to="/about" variant="ghost-light">
              Read our story
            </ButtonLink>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/** Big type index of categories. On desktop, a photo follows the pointer across the list. */
function CategoryIndex({ categories }: { categories: Category[] }) {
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
          no="04"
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

function Reviews({ data }: { data: HomeData }) {
  if (!data.reviews.length) return null;
  return (
    <section className="section voices" aria-labelledby="voices-title">
      <div className="wrap">
        <SectionHead
          no="05"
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

const PROMISES = [
  { icon: "truck", title: "Nationwide delivery", text: "Lagos in 1–2 days, everywhere else in 3–5." },
  { icon: "return", title: "14-day returns", text: "Changed your mind? Send it back unworn." },
  { icon: "lock", title: "Secure payment", text: "Cards, transfer and USSD via Paystack." },
  { icon: "leaf", title: "Made in small runs", text: "Less waste, better clothes." },
];

export default function Home() {
  const { data, loading, error, reload } = useApi<HomeData>("/home");
  const { site } = useSite();

  if (error) return <ErrorState message={error.message} onRetry={reload} />;
  if (loading || !data) {
    return (
      <div className="wrap section" aria-busy="true">
        <div className="skeleton" style={{ height: "62vh" }} />
      </div>
    );
  }

  return (
    <>
      <Hero data={data} />
      <Marquee />

      <section className="section" aria-labelledby="new-title">
        <div className="wrap">
          <SectionHead
            no="01"
            kicker="New arrivals"
            title={
              <span id="new-title">
                Just <em>landed</em>
              </span>
            }
            action={<ArrowLink to="/shop?sort=newest">Shop all new</ArrowLink>}
          />
        </div>
        <Rail products={data.new_arrivals} />
      </section>

      <Collections data={data} />
      <Campaign data={data} />
      <Favourites data={data} />
      <Story data={data} />
      <CategoryIndex categories={site.categories} />
      <Reviews data={data} />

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
