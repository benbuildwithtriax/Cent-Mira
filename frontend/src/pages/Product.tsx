import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, useParams } from "react-router-dom";
import { DETAILS } from "../brand";
import { Emblem, FigureRule } from "../components/emblem/Emblem";
import { photo } from "../brandPhotos";
import { SIZE_CHARTS_CONFIRMED, SizeGuide, chartFor } from "../components/catalog/SizeGuide";
import { Icon } from "../components/Icon";
import { NewsletterForm } from "../components/layout/Footer";
import { Img } from "../components/Img";
import { ProductGrid } from "../components/ProductCard";
import { Button, Crumbs, ErrorState, Field, Modal, Pager, Price, Stars, Stepper, TextField } from "../components/ui";
import { useAuth } from "../context/auth";
import { useCart } from "../context/cart";
import { useSite } from "../context/site";
import { useWishlist } from "../context/wishlist";
import { api, ApiError } from "../lib/api";
import { discountPercent, formatDate, money, plural } from "../lib/format";
import { useApi, useEscape, useLockBodyScroll, useTitle } from "../lib/hooks";
import { recentSlugs, rememberProduct } from "../lib/recent";
import type { ImageData, ProductCardData, ProductDetail, Review, ShippingMethod, Variant } from "../lib/types";
import NotFound from "./NotFound";
import "../styles/catalog.css";

const LOW_STOCK = 5;
const MAX_PER_LINE = 20;

/* ----------------------------------------------------------------- gallery */
function Lightbox({ images, index, onIndex, onClose, name }: {
  images: ImageData[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
  name: string;
}) {
  const close = useRef<HTMLButtonElement | null>(null);
  useLockBodyScroll(true);
  useEscape(true, onClose);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const keys = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") onIndex((index + 1) % images.length);
      if (event.key === "ArrowLeft") onIndex((index - 1 + images.length) % images.length);
    };
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener("keydown", keys);
      previous?.focus?.();
    };
  }, [index, images.length, onIndex]);

  const image = images[index];
  return createPortal(
    <div className="pdp-lightbox" role="dialog" aria-modal="true" aria-label={`${name}: image ${index + 1} of ${images.length}`}>
      <button type="button" className="pdp-lightbox__backdrop" onClick={onClose} aria-label="Close image viewer" tabIndex={-1} />
      <img className="pdp-lightbox__img" src={image.url} alt={image.alt || name} />
      <div className="pdp-lightbox__bar">
        <span className="label">
          {index + 1} / {images.length}
        </span>
        <button type="button" className="icon-btn" ref={close} onClick={onClose} aria-label="Close image viewer">
          <Icon name="close" />
        </button>
      </div>
      {images.length > 1 && (
        <>
          <button
            type="button"
            className="pdp-lightbox__nav pdp-lightbox__nav--prev"
            onClick={() => onIndex((index - 1 + images.length) % images.length)}
            aria-label="Previous image"
          >
            <Icon name="arrow-left" />
          </button>
          <button
            type="button"
            className="pdp-lightbox__nav pdp-lightbox__nav--next"
            onClick={() => onIndex((index + 1) % images.length)}
            aria-label="Next image"
          >
            <Icon name="arrow" />
          </button>
        </>
      )}
    </div>,
    document.body,
  );
}

function Gallery({ images, name, soldOut, off }: { images: ImageData[]; name: string; soldOut: boolean; off: number }) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const [origin, setOrigin] = useState<string | null>(null);
  const touch = useRef<number | null>(null);

  // A new colourway reorders the images; start again from the first.
  const signature = images.map((image) => image.id ?? image.url).join(",");
  useEffect(() => setIndex(0), [signature]);

  const current = images[Math.min(index, images.length - 1)];
  const step = (by: number) => setIndex((value) => (value + by + images.length) % images.length);

  function zoom(event: MouseEvent<HTMLButtonElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    setOrigin(`${((event.clientX - box.left) / box.width) * 100}% ${((event.clientY - box.top) / box.height) * 100}%`);
  }

  if (!current) {
    return (
      <div className="pdp-gallery">
        <div className="pdp-gallery__main">
          <Img alt={name} ratio="4 / 5" />
        </div>
      </div>
    );
  }

  return (
    <div className="pdp-gallery">
      {images.length > 1 && (
        <ul className="pdp-gallery__thumbs" aria-label="Product images">
          {images.map((image, position) => (
            <li key={image.id ?? image.url}>
              <button
                type="button"
                className="pdp-gallery__thumb"
                aria-current={position === index}
                aria-label={`Show image ${position + 1} of ${images.length}`}
                onClick={() => setIndex(position)}
              >
                <Img image={image} alt="" ratio="4 / 5" sizes="80px" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="pdp-gallery__main">
        <button
          type="button"
          className={`pdp-gallery__zoom ${origin ? "is-zoomed" : ""}`}
          style={origin ? ({ "--origin": origin } as CSSProperties) : undefined}
          onMouseMove={zoom}
          onMouseLeave={() => setOrigin(null)}
          onClick={() => setOpen(true)}
          onTouchStart={(event) => (touch.current = event.touches[0].clientX)}
          onTouchEnd={(event) => {
            const moved = event.changedTouches[0].clientX - (touch.current ?? 0);
            if (Math.abs(moved) > 40 && images.length > 1) {
              event.preventDefault();
              step(moved < 0 ? 1 : -1);
            }
          }}
          aria-label={`Open full-size image of ${name}`}
        >
          <Img key={current.id ?? current.url} image={current} alt={current.alt || name} eager ratio="4 / 5" sizes="(min-width: 900px) 48vw, 100vw" />
        </button>
        <div className="product-card__tags">
          {soldOut ? <span className="tag tag--out">Sold out</span> : off > 0 && <span className="tag tag--sale">−{off}%</span>}
        </div>
        <span className="pdp-gallery__hint" aria-hidden="true">
          <Icon name="search" size="sm" /> <span className="hide-mobile">Hover to zoom · click to enlarge</span>
          <span className="hide-desktop">Tap to enlarge</span>
        </span>
        {images.length > 1 && (
          <div className="pdp-gallery__steps">
            <button type="button" onClick={() => step(-1)} aria-label="Previous image">
              <Icon name="arrow-left" size="sm" />
            </button>
            <span aria-live="polite">
              {index + 1} / {images.length}
            </span>
            <button type="button" onClick={() => step(1)} aria-label="Next image">
              <Icon name="arrow" size="sm" />
            </button>
          </div>
        )}
      </div>
      {open && <Lightbox images={images} index={index} onIndex={setIndex} onClose={() => setOpen(false)} name={name} />}
    </div>
  );
}

/* ----------------------------------------------------------------- reviews */
function ReviewForm({ product, onDone }: { product: ProductDetail; onDone: () => void }) {
  const { user } = useAuth();
  const location = useLocation();
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<string | null>(null);

  if (sent) {
    return (
      <p className="alert alert--success" role="status">
        {sent}
      </p>
    );
  }
  if (!user) {
    return (
      <div className="pdp-review-gate">
        <p>Worn it? Sign in to tell us how it fits and feels.</p>
        <Link className="btn btn--ghost btn--sm" to={`/login?next=${encodeURIComponent(location.pathname + "#reviews")}`}>
          Sign in to review
        </Link>
      </div>
    );
  }
  if (product.my_review) {
    return (
      <p className="alert" role="status">
        {product.my_review.status === "approved"
          ? `You rated this piece ${product.my_review.rating} out of 5. Thank you.`
          : product.my_review.status === "pending"
            ? "Thank you. Your review is waiting for approval and will appear here soon."
            : "Your review of this piece was not published."}
      </p>
    );
  }
  if (!product.can_review) return null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const problems: Record<string, string> = {};
    if (!rating) problems.rating = "Choose a rating from one to five stars.";
    if (body.trim().length < 10) problems.body = "Tell us a little more: at least 10 characters.";
    setFields(problems);
    setError(null);
    if (Object.keys(problems).length) return;
    setSending(true);
    try {
      const result = await api.post<Review>(`/products/${product.slug}/reviews`, { rating, title: title.trim() || undefined, body: body.trim() });
      setSent(result.message || "Thank you. Your review will appear once it has been approved.");
      onDone();
    } catch (err) {
      if (err instanceof ApiError) {
        setFields(err.fields);
        setError(Object.keys(err.fields).length ? null : err.message);
      } else {
        setError("We could not send your review. Please try again.");
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <form className="pdp-review-form" onSubmit={submit} noValidate>
      <h3 className="panel__title">Write a review</h3>
      <fieldset className="pdp-rate" aria-describedby={fields.rating ? "rate-error" : undefined}>
        <legend className="field__label">Your rating</legend>
        <div className="pdp-rate__stars">
          {[1, 2, 3, 4, 5].map((star) => (
            <label key={star} className={star <= rating ? "is-on" : ""}>
              <input type="radio" name="rating" value={star} checked={rating === star} onChange={() => setRating(star)} className="sr-only" />
              <Icon name="star" />
              <span className="sr-only">{plural(star, "star")}</span>
            </label>
          ))}
        </div>
        {fields.rating && (
          <p className="field__error" id="rate-error" role="alert">
            {fields.rating}
          </p>
        )}
      </fieldset>
      <Field label="Headline" optional maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} error={fields.title} />
      <TextField
        label="Your review"
        rows={4}
        maxLength={2000}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        error={fields.body}
        hint="Fit, fabric, how it has worn. Reviews are checked before they are published."
      />
      {error && (
        <p className="alert alert--error" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" loading={sending}>
        Send review
      </Button>
    </form>
  );
}

function Reviews({ product, onChanged }: { product: ProductDetail; onChanged: () => void }) {
  const [page, setPage] = useState(1);
  const head = useRef<HTMLDivElement | null>(null);
  const { data, meta, loading, error, reload } = useApi<Review[]>(`/products/${product.slug}/reviews?page=${page}`);
  const summary = (meta?.summary as { average: number | null; count: number } | undefined) || product.rating;
  const breakdown = (meta?.breakdown as Record<string, number> | undefined) || {};

  return (
    <section className="pdp-reviews" id="reviews" aria-labelledby="reviews-title">
      <div className="pdp-reviews__summary" ref={head}>
        <p className="kicker">Reviews</p>
        <h2 id="reviews-title" className="display display--m">
          Worn &amp; <em>reviewed</em>
        </h2>
        {summary.count > 0 && summary.average !== null ? (
          <>
            <p className="pdp-reviews__score">
              <span>{summary.average.toFixed(1)}</span>
              <span>
                <Stars value={summary.average} />
                <span className="muted">Based on {plural(summary.count, "review")}</span>
              </span>
            </p>
            <ul className="pdp-reviews__bars" aria-label="Rating breakdown">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = breakdown[String(star)] || 0;
                return (
                  <li key={star}>
                    <span>{star}★</span>
                    <span className="pdp-reviews__bar" aria-hidden="true">
                      <span style={{ width: `${summary.count ? (count / summary.count) * 100 : 0}%` }} />
                    </span>
                    <span className="muted">
                      {count}
                      <span className="sr-only"> {plural(count, "review").replace(/^\d+ /, "")} with {star} stars</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <p className="muted">No reviews yet. Be the first to tell us how it wears.</p>
        )}
        <ReviewForm product={product} onDone={onChanged} />
      </div>

      <div className="pdp-reviews__list" aria-busy={loading}>
        {error ? (
          <ErrorState message={error.message} onRetry={reload} />
        ) : !data ? (
          <div className="skeleton" style={{ height: "12rem" }} />
        ) : data.length === 0 ? (
          <p className="pdp-reviews__none">Reviews from customers will appear here once they have been approved.</p>
        ) : (
          <>
            <ul>
              {data.map((review) => (
                <li key={review.id} className="pdp-review">
                  <div className="pdp-review__top">
                    <Stars value={review.rating} />
                    <time dateTime={review.created_at}>{formatDate(review.created_at)}</time>
                  </div>
                  {review.title && <h3>{review.title}</h3>}
                  <p>{review.body}</p>
                  <p className="pdp-review__by">
                    <strong>{review.author}</strong>
                    {review.is_verified && <span className="pill pill--good">Verified buyer</span>}
                  </p>
                </li>
              ))}
            </ul>
            <Pager
              page={page}
              pages={meta?.pages || 1}
              onChange={(value) => {
                setPage(value);
                head.current?.scrollIntoView({ block: "start" });
              }}
            />
          </>
        )}
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------- page */
function Accordion({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details className="pdp-acc" open={open}>
      <summary>
        {title}
        <Icon name="plus" size="sm" />
      </summary>
      <div className="pdp-acc__body">{children}</div>
    </details>
  );
}

/** Three quiet close-ups from the workshop and the range, in the brand's own words. */
function HouseDetails() {
  return (
    <section className="pdp-details" aria-labelledby="details-title">
      <div className="pdp-details__copy">
        <Emblem className="pdp-details__emblem" draw />
        <p className="kicker">Cent Mira, up close</p>
        <h2 id="details-title" className="display display--m">
          Every piece represents <em>a journey.</em>
        </h2>
        <p className="muted">Close-ups from across the Cent Mira range.</p>
      </div>
      <ul className="pdp-details__strip">
        {DETAILS.map((item) => {
          const image = photo(item.photo);
          return (
            <li key={item.photo}>
              <figure>
                <Img image={image} alt={image.alt} ratio="1 / 1" sizes="(min-width: 900px) 17vw, 30vw" />
                <figcaption>{item.caption}</figcaption>
              </figure>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function RecentlyViewed({ slug }: { slug: string }) {
  const slugs = useMemo(() => recentSlugs().filter((item) => item !== slug).slice(0, 4), [slug]);
  const { data } = useApi<ProductCardData[]>(slugs.length ? `/products?slugs=${slugs.map(encodeURIComponent).join(",")}` : null);
  if (!data || data.length === 0) return null;
  return (
    <section className="pdp-more" aria-labelledby="recent-title">
      <h2 id="recent-title" className="display display--m">
        Recently <em>viewed</em>
      </h2>
      <ProductGrid products={data} columns={4} />
    </section>
  );
}

function Detail({ product, reload }: { product: ProductDetail; reload: () => void }) {
  const { add, busy } = useCart();
  const { site } = useSite();
  const wishlist = useWishlist();
  const shipping = useApi<{ methods: ShippingMethod[] }>("/shipping-methods");

  const colors = product.colors;
  const firstAvailable = (list: Variant[]) => list.find((variant) => variant.available > 0);
  const [color, setColor] = useState<string>(() => (firstAvailable(product.variants) || product.variants[0])?.color || "");
  const sizesForColor = useMemo(() => product.variants.filter((variant) => variant.color === color), [product.variants, color]);
  const [size, setSize] = useState<string | null>(() => (sizesForColor.length === 1 ? sizesForColor[0].size : null));
  const [quantity, setQuantity] = useState(1);
  const [prompt, setPrompt] = useState(false);
  const [guide, setGuide] = useState(false);
  const [adding, setAdding] = useState(false);
  const [stuck, setStuck] = useState(false);
  const buy = useRef<HTMLDivElement | null>(null);
  const picker = useRef<HTMLFieldSetElement | null>(null);

  const variant = sizesForColor.find((item) => item.size === size) || null;
  const available = variant?.available ?? 0;
  const max = Math.max(1, Math.min(available, MAX_PER_LINE));
  const price = variant?.price ?? product.price;
  const off = discountPercent(price, product.compare_at_price);
  const soldOut = !product.in_stock;
  // A piece with no sizes set up yet is on show but cannot be ordered.
  const comingSoon = product.variants.length === 0;
  const saved = wishlist.has(product.id);
  const chart = SIZE_CHARTS_CONFIRMED ? chartFor(product.size_guide) : null;

  // Colour-specific photographs lead when their colourway is chosen.
  const images = useMemo(() => {
    const mine = product.images.filter((image) => image.color === color);
    return mine.length ? [...mine, ...product.images.filter((image) => image.color !== color)] : product.images;
  }, [product.images, color]);

  function chooseColor(next: string) {
    setColor(next);
    const options = product.variants.filter((item) => item.color === next);
    const same = options.find((item) => item.size === size && item.available > 0);
    setSize(same ? same.size : options.length === 1 ? options[0].size : null);
    setQuantity(1);
  }

  useEffect(() => {
    if (quantity > max) setQuantity(max);
  }, [max, quantity]);

  // The sticky bar appears on small screens once the main button has scrolled away.
  useEffect(() => {
    const node = buy.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setStuck(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  async function addToBag() {
    if (!variant) {
      setPrompt(true);
      picker.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      picker.current?.querySelector<HTMLElement>("input:not(:disabled)")?.focus({ preventScroll: true });
      return;
    }
    if (available <= 0) return;
    setAdding(true);
    const done = await add(variant.id, quantity);
    setAdding(false);
    if (done) {
      setQuantity(1);
      reload();
    }
  }

  const buttonLabel = comingSoon ? "Coming soon" : soldOut ? "Sold out" : variant && available <= 0 ? "Sold out in this size" : variant ? `Add to bag · ${money(price * quantity)}` : "Select a size";
  const delivery = shipping.data?.methods.filter((method) => !method.is_pickup) || [];
  const pickup = shipping.data?.methods.find((method) => method.is_pickup);
  const threshold = site.store.free_shipping_threshold;

  return (
    <>
      <div className="wrap pdp">
        <Crumbs
          items={[
            { label: "Home", to: "/" },
            { label: "Shop", to: "/shop" },
            ...(product.category ? [{ label: product.category.name, to: `/shop/${product.category.slug}` }] : []),
            { label: product.name },
          ]}
        />

        <div className="pdp__grid">
          <Gallery images={images} name={product.name} soldOut={soldOut && !comingSoon} off={off} />

          <div className="pdp-info">
            <p className="eyebrow">
              {product.category?.name || "Cent Mira"}
              {product.is_new && " · New"}
            </p>
            <h1 className="display display--m pdp-info__name">{product.name}</h1>
            {product.subtitle && <p className="pdp-info__subtitle">{product.subtitle}</p>}

            <div className="pdp-info__priceRow">
              <p className="pdp-info__price">
                <Price price={price} compareAt={product.compare_at_price} />
                {off > 0 && <span className="pill pill--clay">Save {off}%</span>}
              </p>
              {product.rating.count > 0 && product.rating.average !== null && (
                <a href="#reviews" className="pdp-info__rating">
                  <Stars value={product.rating.average} />
                  <span>
                    {product.rating.average.toFixed(1)} · {plural(product.rating.count, "review")}
                  </span>
                </a>
              )}
            </div>

            {colors.length > 0 && (
              <fieldset className="pdp-opt">
                <legend>
                  <span className="label">Colour</span> <span className="pdp-opt__value">{color}</span>
                </legend>
                <div className="pdp-colors">
                  {colors.map((item) => {
                    const stocked = product.variants.some((v) => v.color === item.name && v.available > 0);
                    return (
                      <label key={item.name} className={`pdp-color ${stocked ? "" : "is-out"}`} title={stocked ? item.name : `${item.name} — sold out`}>
                        <input type="radio" name="color" className="sr-only" checked={color === item.name} onChange={() => chooseColor(item.name)} />
                        <span className="pdp-color__dot" style={{ background: item.hex }} aria-hidden="true" />
                        <span className="sr-only">
                          {item.name}
                          {stocked ? "" : " (sold out)"}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}

            <fieldset className={`pdp-opt ${prompt && !variant ? "is-prompt" : ""}`} ref={picker} aria-describedby="size-help" hidden={comingSoon}>
              <legend>
                <span className="label">Size</span> <span className="pdp-opt__value">{size || "Choose one"}</span>
                {chart && (
                  <button type="button" className="pdp-opt__guide link" onClick={() => setGuide(true)}>
                    <Icon name="ruler" size="sm" /> Size guide
                  </button>
                )}
              </legend>
              <div className="pdp-sizes">
                {sizesForColor.map((item) => (
                  <label key={item.id} className={`pdp-size ${item.available <= 0 ? "is-out" : ""}`}>
                    <input
                      type="radio"
                      name="size"
                      className="sr-only"
                      checked={size === item.size}
                      disabled={item.available <= 0}
                      onChange={() => {
                        setSize(item.size);
                        setPrompt(false);
                        setQuantity(1);
                      }}
                    />
                    <span>
                      {item.size}
                      {item.available <= 0 && <span className="sr-only"> (sold out)</span>}
                    </span>
                  </label>
                ))}
              </div>
              <p id="size-help" className="pdp-stock" role="status" aria-live="polite">
                {prompt && !variant ? (
                  <span className="pdp-stock--warn">Please choose a size first.</span>
                ) : soldOut ? (
                  <span className="pdp-stock--out">This piece is sold out. Save it to your wishlist to find it again.</span>
                ) : !variant ? (
                  <span className="muted">Sizes with a line through them are sold out.</span>
                ) : available <= 0 ? (
                  <span className="pdp-stock--out">Sold out in {size}.</span>
                ) : available <= LOW_STOCK ? (
                  <span className="pdp-stock--low">
                    <span className="pdp-stock__dot" aria-hidden="true" /> Only {available} left in {size}
                  </span>
                ) : (
                  <span className="pdp-stock--in">
                    <span className="pdp-stock__dot" aria-hidden="true" /> In stock, ready to ship
                  </span>
                )}
              </p>
            </fieldset>

            {comingSoon && (
              <div className="pdp-soon">
                <p className="pdp-soon__title">
                  <span className="tag tag--new">Coming soon</span> Not open for orders yet
                </p>
                <p className="pdp-soon__text">Leave your email and you will hear first when this piece opens. No noise, just the news.</p>
                <NewsletterForm source="product-page" />
                <button
                  type="button"
                  className={`pdp-soon__wish ${saved ? "is-saved" : ""}`}
                  aria-pressed={saved}
                  onClick={() => void wishlist.toggle(product.id)}
                >
                  <Icon name="heart" size="sm" /> {saved ? "Saved to your wishlist" : "Save to your wishlist"}
                </button>
              </div>
            )}
            <div className="pdp-buy" ref={buy} hidden={comingSoon}>
              <Stepper value={quantity} max={max} onChange={setQuantity} disabled={!variant || available <= 0} />
              <Button
                size="lg"
                className="pdp-buy__add"
                onClick={addToBag}
                loading={adding}
                disabled={soldOut || (!!variant && available <= 0) || (busy && !adding)}
              >
                {buttonLabel}
              </Button>
              <button
                type="button"
                className={`pdp-buy__wish ${saved ? "is-saved" : ""}`}
                aria-pressed={saved}
                aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
                onClick={() => void wishlist.toggle(product.id)}
              >
                <Icon name="heart" />
              </button>
            </div>
            {variant && available > 0 && quantity >= max && max < MAX_PER_LINE && (
              <p className="pdp-buy__cap muted">That is every piece we have left in this size.</p>
            )}

            <ul className="pdp-notes">
              <li>
                <Icon name="truck" size="sm" />
                <span>
                  {threshold > 0 ? `Free delivery on orders over ${money(threshold)}. ` : ""}
                  {delivery[0] ? `${delivery[0].name}: ${delivery[0].eta || ""}`.trim() : "Delivery across Nigeria."}
                </span>
              </li>
              <li>
                <Icon name="return" size="sm" />
                <span>
                  Personalised care on every order. <Link to="/help#returns" className="link">Returns &amp; exchanges</Link>
                </span>
              </li>
              <li>
                <Icon name="lock" size="sm" />
                <span>Secure checkout by card, bank transfer or USSD.</span>
              </li>
            </ul>

            <div className="pdp-accs">
              {product.description && (
                <Accordion title="Description" open>
                  <p>{product.description}</p>
                  {product.collections.length > 0 && (
                    <p className="pdp-acc__collections">
                      Part of{" "}
                      {product.collections.map((collection, index) => (
                        <span key={collection.id}>
                          {index > 0 && ", "}
                          <Link className="link" to={`/collections/${collection.slug}`}>
                            {collection.name}
                          </Link>
                        </span>
                      ))}
                    </p>
                  )}
                </Accordion>
              )}
              {(product.details.length > 0 || variant) && (
                <Accordion title="Details & specifications">
                  <dl className="pdp-specs">
                    {product.details.map((detail) => (
                      <div key={detail.label}>
                        <dt>{detail.label}</dt>
                        <dd>{detail.value}</dd>
                      </div>
                    ))}
                    {variant && (
                      <div>
                        <dt>SKU</dt>
                        <dd>{variant.sku}</dd>
                      </div>
                    )}
                  </dl>
                </Accordion>
              )}
              {product.care && (
                <Accordion title="Care">
                  <p>{product.care}</p>
                </Accordion>
              )}
              <Accordion title="Delivery & returns">
                {delivery.length > 0 ? (
                  <dl className="pdp-specs">
                    {delivery.map((method) => (
                      <div key={method.id}>
                        <dt>{method.name}</dt>
                        <dd>
                          {method.eta} · {method.price > 0 ? money(method.price) : "Free"}
                        </dd>
                      </div>
                    ))}
                    {pickup && (
                      <div>
                        <dt>{pickup.name}</dt>
                        <dd>
                          {pickup.eta} · {pickup.price > 0 ? money(pickup.price) : "Free"}
                        </dd>
                      </div>
                    )}
                  </dl>
                ) : (
                  <p>Delivery options and prices are shown at checkout once you enter your address.</p>
                )}
                <p>
                  Not right? Tell us and we will look after it. <Link to="/help#delivery" className="link">Full delivery details</Link>
                </p>
              </Accordion>
            </div>
          </div>
        </div>

        <HouseDetails />

        <Reviews product={product} onChanged={reload} />

        {product.related.length > 0 && <FigureRule name="right" className="pdp-rule" />}
        {product.related.length > 0 && (
          <section className="pdp-more" aria-labelledby="related-title">
            <h2 id="related-title" className="display display--m">
              Wear it <em>with</em>
            </h2>
            <ProductGrid products={product.related} columns={4} />
          </section>
        )}
        <RecentlyViewed slug={product.slug} />
      </div>

      {!soldOut && !comingSoon && (
        <div className={`pdp-sticky hide-desktop ${stuck ? "is-on" : ""}`} aria-hidden={!stuck}>
          <div className="pdp-sticky__text">
            <span className="pdp-sticky__name">{product.name}</span>
            <span>
              {money(price)}
              {variant ? ` · ${variant.color} / ${variant.size}` : ""}
            </span>
          </div>
          <Button size="sm" onClick={addToBag} loading={adding} disabled={!!variant && available <= 0} tabIndex={stuck ? 0 : -1}>
            {variant ? "Add to bag" : "Select size"}
          </Button>
        </div>
      )}

      <Modal open={guide} onClose={() => setGuide(false)} title="Size guide" width={720}>
        <SizeGuide initial={product.size_guide} />
        <p className="muted" style={{ marginTop: "1rem", fontSize: "var(--text-sm)" }}>
          Between sizes or unsure? <Link to="/help#sizing" className="link" onClick={() => setGuide(false)}>Read how our pieces fit</Link>.
        </p>
      </Modal>
    </>
  );
}

export default function Product() {
  const { slug = "" } = useParams();
  const { data, error, reload } = useApi<ProductDetail>(`/products/${slug}`);
  const product = data && data.slug === slug ? data : null;
  useTitle(product?.name);

  useEffect(() => {
    if (product) rememberProduct(product.slug);
  }, [product]);

  if (error) return error.status === 404 ? <NotFound /> : <ErrorState message={error.message} onRetry={reload} />;
  if (!product) {
    return (
      <div className="wrap pdp" aria-busy="true">
        <div className="pdp__grid">
          <div className="skeleton" style={{ aspectRatio: "4 / 5" }} />
          <div>
            <div className="skeleton skeleton--line" style={{ width: "30%" }} />
            <div className="skeleton" style={{ height: "4rem", marginTop: "1rem", width: "80%" }} />
            <div className="skeleton skeleton--line" style={{ width: "40%", marginTop: "1.5rem" }} />
            <div className="skeleton" style={{ height: "3.5rem", marginTop: "2.5rem" }} />
          </div>
        </div>
      </div>
    );
  }
  // Keyed by slug so option state never leaks from one product to the next.
  return <Detail key={product.slug} product={product} reload={reload} />;
}
