import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { useSite } from "../../context/site";
import { useApi, useDebounced, useEscape, useLockBodyScroll } from "../../lib/hooks";
import type { ProductCardData } from "../../lib/types";
import { Icon } from "../Icon";
import { Img } from "../Img";
import { Price } from "../ui";

interface Suggestions {
  products: ProductCardData[];
  categories: { name: string; slug: string }[];
}

/** Search panel that drops from the top with live results as you type. */
export function SearchOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { site } = useSite();
  const navigate = useNavigate();
  const [term, setTerm] = useState("");
  const debounced = useDebounced(term.trim(), 220);
  const input = useRef<HTMLInputElement | null>(null);
  const { data, loading } = useApi<Suggestions>(
    open && debounced.length >= 2 ? `/search/suggest?q=${encodeURIComponent(debounced)}` : null,
  );

  useLockBodyScroll(open);
  useEscape(open, onClose);

  useEffect(() => {
    if (open) {
      setTerm("");
      window.setTimeout(() => input.current?.focus(), 60);
    }
  }, [open]);

  if (!open) return null;

  function seeAll() {
    if (!term.trim()) return;
    navigate(`/shop?q=${encodeURIComponent(term.trim())}`);
    onClose();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    seeAll();
  }

  const hasQuery = debounced.length >= 2;
  const empty = hasQuery && !loading && data && !data.products.length && !data.categories.length;

  return createPortal(
    <>
      <div className="scrim" onClick={onClose} aria-hidden="true" />
      <div className="search" role="dialog" aria-modal="true" aria-label="Search the shop">
        <div className="wrap">
          <form className="search__form" role="search" onSubmit={submit}>
            <Icon name="search" />
            <label htmlFor="site-search" className="sr-only">
              Search products
            </label>
            <input
              id="site-search"
              ref={input}
              className="search__input"
              type="search"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder="Search for a jacket, a colour, a mood…"
              autoComplete="off"
              enterKeyHint="search"
            />
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close search">
              <Icon name="close" />
            </button>
          </form>

          <div className="search__results" aria-live="polite">
            {!hasQuery && (
              <div>
                <p className="label muted">Popular right now</p>
                <ul className="search__chips">
                  {site.categories.slice(0, 6).map((category) => (
                    <li key={category.id}>
                      <Link to={`/shop/${category.slug}`} onClick={onClose}>
                        {category.name}
                      </Link>
                    </li>
                  ))}
                  <li>
                    <Link to="/shop?on_sale=1" onClick={onClose}>
                      Sale
                    </Link>
                  </li>
                </ul>
              </div>
            )}
            {hasQuery && loading && <p className="muted">Searching…</p>}
            {empty && (
              <p className="muted">
                Nothing for “{debounced}” yet. Try a colour like <em>clay</em> or a piece like <em>shirt</em>.
              </p>
            )}
            {hasQuery && data && (data.products.length > 0 || data.categories.length > 0) && (
              <>
                {data.categories.length > 0 && (
                  <ul className="search__chips">
                    {data.categories.map((category) => (
                      <li key={category.slug}>
                        <Link to={`/shop/${category.slug}`} onClick={onClose}>
                          {category.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                <ul className="search__grid">
                  {data.products.map((product) => (
                    <li key={product.id}>
                      <Link to={`/products/${product.slug}`} className="search__hit" onClick={onClose}>
                        <Img image={product.image} alt="" ratio="4 / 5" sizes="160px" />
                        <span>
                          <span className="search__hit-name">{product.name}</span>
                          <span className="muted">
                            <Price price={product.price} compareAt={product.compare_at_price} />
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <button type="button" className="arrow-link" onClick={seeAll}>
                  See all results <Icon name="arrow" size="sm" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
}
