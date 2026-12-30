import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useSite } from "../../context/site";
import { api, ApiError } from "../../lib/api";
import { Icon } from "../Icon";

export function NewsletterForm({ source = "footer", dark }: { source?: string; dark?: boolean }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setState("sending");
    try {
      await api.post("/newsletter", { email, source });
      setState("done");
    } catch (err) {
      setState("idle");
      setError(err instanceof ApiError ? err.fields.email || err.message : "Please try again.");
    }
  }

  if (state === "done") {
    return (
      <p className={`newsletter__done ${dark ? "newsletter__done--dark" : ""}`} role="status">
        <Icon name="check" /> You are on the list. Look out for the next drop.
      </p>
    );
  }

  return (
    <form className={`newsletter ${dark ? "newsletter--dark" : ""}`} onSubmit={submit} noValidate>
      <label htmlFor={`newsletter-${source}`} className="sr-only">
        Email address
      </label>
      <input
        id={`newsletter-${source}`}
        type="email"
        className="newsletter__input"
        placeholder="you@example.com"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        autoComplete="email"
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `newsletter-${source}-error` : undefined}
      />
      <button type="submit" className="newsletter__submit" disabled={state === "sending"} aria-label="Subscribe">
        {state === "sending" ? <span className="spinner" aria-hidden="true" /> : <Icon name="arrow" />}
      </button>
      {error && (
        <p className="newsletter__error" id={`newsletter-${source}-error`} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export function Footer() {
  const { site } = useSite();
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="site-footer__top">
          <div className="site-footer__signup">
            <p className="eyebrow eyebrow--light">The Cent Mira letter</p>
            <h2 className="display display--m">
              Get the <em>drop</em> first.
            </h2>
            <p className="site-footer__blurb">
              New pieces, restocks and the occasional studio story. Twice a month, never more.
            </p>
            <NewsletterForm dark />
          </div>

          <nav className="site-footer__cols" aria-label="Footer">
            <div>
              <h3 className="label">Shop</h3>
              <ul>
                <li><Link to="/shop?sort=newest">New arrivals</Link></li>
                {site.categories.slice(0, 6).map((category) => (
                  <li key={category.id}>
                    <Link to={`/shop/${category.slug}`}>{category.name}</Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="label">Collections</h3>
              <ul>
                {site.collections.slice(0, 5).map((collection) => (
                  <li key={collection.id}>
                    <Link to={`/collections/${collection.slug}`}>{collection.name}</Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="label">Help</h3>
              <ul>
                <li><Link to="/track-order">Track an order</Link></li>
                <li><Link to="/help#delivery">Delivery</Link></li>
                <li><Link to="/help#returns">Returns &amp; exchanges</Link></li>
                <li><Link to="/help#sizing">Size guide</Link></li>
                <li><Link to="/account">Your account</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="label">Studio</h3>
              <ul>
                <li><Link to="/about">Our story</Link></li>
                {site.store.support_email && (
                  <li>
                    <a href={`mailto:${site.store.support_email}`}>{site.store.support_email}</a>
                  </li>
                )}
                {site.store.support_phone && (
                  <li>
                    <a href={`tel:${site.store.support_phone.replace(/\s/g, "")}`}>{site.store.support_phone}</a>
                  </li>
                )}
                {site.store.instagram && (
                  <li>
                    <a href={site.store.instagram} target="_blank" rel="noreferrer noopener">
                      Instagram <Icon name="external" size="sm" style={{ display: "inline", verticalAlign: "-2px" }} />
                    </a>
                  </li>
                )}
              </ul>
            </div>
          </nav>
        </div>

        <p className="site-footer__mark" aria-hidden="true">
          Cent <em>Mira</em>
        </p>

        <div className="site-footer__base">
          <p>© {year} {site.store.name}. Made slow in Lagos.</p>
          <ul className="site-footer__pay" aria-label="Ways to pay">
            <li>Cards</li>
            <li>Bank transfer</li>
            <li>USSD</li>
            {site.store.pay_on_delivery_enabled && <li>Pay on delivery</li>}
          </ul>
        </div>
      </div>
    </footer>
  );
}
