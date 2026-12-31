import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { query } from "../../lib/api";
import { fromKobo, money, plural, toKobo } from "../../lib/format";
import { useApi } from "../../lib/hooks";
import type { Facets, ProductCardData } from "../../lib/types";
import { Icon } from "../Icon";
import { ProductCard, ProductCardSkeleton } from "../ProductCard";
import { Button, Drawer, Empty, ErrorState, Pager } from "../ui";

const SORTS = [
  { value: "featured", label: "Featured" },
  { value: "newest", label: "Newest" },
  { value: "best_selling", label: "Best selling" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
];
const FLAGS = [
  { key: "in_stock", label: "In stock only" },
  { key: "on_sale", label: "On sale" },
  { key: "new", label: "New this month" },
  { key: "featured", label: "Staff picks" },
] as const;
const PER_PAGE = 12;

const list = (value: string | null) => (value ? value.split(",").filter(Boolean) : []);
const flag = (value: string | null) => value === "1" || value === "true";
/** Price bounds live in the URL as whole naira; anything else is ignored. */
const naira = (value: string | null) => (value && /^\d+$/.test(value) ? Number(value) : null);

interface Props {
  /** Fixed browsing scope; the visitor's own filters are layered on top from the URL. */
  category?: string;
  collection?: string;
  emptyAction?: ReactNode;
}

/** Filterable, sortable, paginated product grid. Every control is reflected in the URL. */
export function Listing({ category, collection, emptyAction }: Props) {
  const [params, setParams] = useSearchParams();
  const [drawer, setDrawer] = useState(false);
  const top = useRef<HTMLDivElement | null>(null);

  const q = (params.get("q") || "").trim();
  const sizes = list(params.get("size"));
  const colors = list(params.get("color"));
  const min = naira(params.get("min_price"));
  const max = naira(params.get("max_price"));
  const sort = SORTS.some((item) => item.value === params.get("sort")) ? params.get("sort")! : "featured";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const flags = Object.fromEntries(FLAGS.map(({ key }) => [key, flag(params.get(key))])) as Record<(typeof FLAGS)[number]["key"], boolean>;

  const scope = { q, category, collection };
  const facets = useApi<Facets>(`/products/facets${query(scope)}`);
  const products = useApi<ProductCardData[]>(
    `/products${query({
      ...scope,
      size: sizes,
      color: colors,
      ...flags,
      min_price: min !== null ? min * 100 : null,
      max_price: max !== null ? max * 100 : null,
      sort,
      page,
      per_page: PER_PAGE,
    })}`,
  );

  function update(patch: Record<string, string | string[] | boolean | null>, keepPage = false) {
    const next = new URLSearchParams(params);
    if (!keepPage) next.delete("page");
    Object.entries(patch).forEach(([key, value]) => {
      const text = Array.isArray(value) ? value.join(",") : value === true ? "1" : value || "";
      if (text) next.set(key, text);
      else next.delete(key);
    });
    setParams(next, { replace: false, preventScrollReset: true });
  }

  const toggle = (key: "size" | "color", current: string[], value: string) =>
    update({ [key]: current.includes(value) ? current.filter((item) => item !== value) : [...current, value] });

  function clearAll() {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    if (sort !== "featured") next.set("sort", sort);
    setParams(next, { preventScrollReset: true });
  }

  function goToPage(value: number) {
    update({ page: value > 1 ? String(value) : null }, true);
    top.current?.scrollIntoView({ block: "start" });
  }

  const chips = useMemo(() => {
    const items: { label: string; clear: () => void }[] = [];
    sizes.forEach((size) => items.push({ label: `Size ${size}`, clear: () => toggle("size", sizes, size) }));
    colors.forEach((color) => items.push({ label: color, clear: () => toggle("color", colors, color) }));
    FLAGS.forEach(({ key, label }) => flags[key] && items.push({ label, clear: () => update({ [key]: null }) }));
    if (min !== null || max !== null) {
      const label =
        min !== null && max !== null
          ? `${money(min * 100)} – ${money(max * 100)}`
          : min !== null
            ? `From ${money(min * 100)}`
            : `Up to ${money(max! * 100)}`;
      items.push({ label, clear: () => update({ min_price: null, max_price: null }) });
    }
    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const total = products.meta?.total ?? 0;
  const pages = products.meta?.pages ?? 1;
  const items = products.data;
  const first = (page - 1) * PER_PAGE + 1;
  // A handful of pieces needs no filters or sorting: show them large, like a lookbook page.
  const boutique = chips.length === 0 && !q && sort === "featured" && !!items && total > 0 && total <= 4;

  // A page number beyond the last page (stale link, filters narrowed) falls back to page one.
  useEffect(() => {
    if (!products.loading && products.meta && page > 1 && page > products.meta.pages) update({ page: null }, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products.loading, products.meta, page]);

  const filters = (idPrefix: string) => (
    <Filters
      idPrefix={idPrefix}
      facets={facets.data}
      sizes={sizes}
      colors={colors}
      flags={flags}
      min={min}
      max={max}
      onToggle={toggle}
      onFlag={(key, value) => update({ [key]: value })}
      onPrice={(low, high) => update({ min_price: low, max_price: high })}
    />
  );

  return (
    <div className={`shop-listing ${boutique ? "shop-listing--boutique" : ""}`} ref={top}>
      <div className="shop-bar">
        <button type="button" className="shop-bar__filter hide-desktop" hidden={boutique} onClick={() => setDrawer(true)} aria-haspopup="dialog">
          <Icon name="filter" size="sm" /> Filter
          {chips.length > 0 && <span className="shop-bar__badge">{chips.length}</span>}
        </button>
        <p className="shop-bar__count" role="status" aria-live="polite">
          {products.loading && !items
            ? "Loading pieces…"
            : total === 0
              ? "No pieces"
              : pages > 1
                ? `${first}–${Math.min(first + PER_PAGE - 1, total)} of ${plural(total, "piece")}`
                : plural(total, "piece")}
        </p>
        <label className="shop-bar__sort" hidden={boutique}>
          <span className="label muted">Sort</span>
          <select value={sort} onChange={(event) => update({ sort: event.target.value === "featured" ? null : event.target.value })}>
            {SORTS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
          <Icon name="chevron" size="sm" />
        </label>
      </div>

      {chips.length > 0 && (
        <ul className="shop-chips" aria-label="Active filters">
          {chips.map((chip) => (
            <li key={chip.label}>
              <button type="button" className="shop-chip" onClick={chip.clear} aria-label={`Remove filter: ${chip.label}`}>
                {chip.label} <Icon name="close" size="sm" />
              </button>
            </li>
          ))}
          <li>
            <button type="button" className="link shop-chips__clear" onClick={clearAll}>
              Clear all
            </button>
          </li>
        </ul>
      )}

      <div className="shop-layout">
        <aside className="shop-side hide-mobile" aria-label="Filters" hidden={boutique}>
          {filters("side")}
        </aside>

        <div className="shop-results" aria-busy={products.loading}>
          <h2 className="sr-only">Pieces</h2>
          {products.error ? (
            <ErrorState message={products.error.message} onRetry={products.reload} />
          ) : !items ? (
            <div className="product-grid shop-grid">
              {Array.from({ length: 6 }, (_, index) => (
                <ProductCardSkeleton key={index} />
              ))}
            </div>
          ) : items.length === 0 ? (
            <Empty
              title={q ? `Nothing found for “${q}”` : "Nothing matches those filters"}
              action={
                chips.length > 0 ? (
                  <Button variant="ghost" onClick={clearAll}>
                    Clear filters
                  </Button>
                ) : (
                  emptyAction
                )
              }
            >
              {chips.length > 0
                ? "Take off a filter or two. The right piece might be one size or colour away."
                : "Try a different word, or browse the whole collection."}
            </Empty>
          ) : (
            <>
              <div className={`product-grid shop-grid ${products.loading ? "is-busy" : ""}`} data-count={boutique ? items.length : undefined}>
                {items.map((product, index) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    eager={index < 3}
                    sizes={boutique ? "(min-width: 700px) 40vw, 50vw" : "(min-width: 1100px) 26vw, (min-width: 700px) 33vw, 50vw"}
                  />
                ))}
              </div>
              <Pager page={page} pages={pages} onChange={goToPage} />
            </>
          )}
        </div>
      </div>

      <Drawer
        open={drawer}
        onClose={() => setDrawer(false)}
        title="Filter"
        side="left"
        footer={
          <div className="shop-drawer-foot">
            <Button variant="ghost" onClick={clearAll} disabled={chips.length === 0}>
              Clear
            </Button>
            <Button onClick={() => setDrawer(false)}>{products.loading ? "Updating…" : `Show ${plural(total, "piece")}`}</Button>
          </div>
        }
      >
        {filters("drawer")}
      </Drawer>
    </div>
  );
}

function Group({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <details className="shop-group" open>
      <summary>
        <span>
          {title}
          {count ? <span className="shop-group__count">{count}</span> : null}
        </span>
        <Icon name="chevron" size="sm" />
      </summary>
      <div className="shop-group__body">{children}</div>
    </details>
  );
}

function Filters({ idPrefix, facets, sizes, colors, flags, min, max, onToggle, onFlag, onPrice }: {
  idPrefix: string;
  facets: Facets | null;
  sizes: string[];
  colors: string[];
  flags: Record<string, boolean>;
  min: number | null;
  max: number | null;
  onToggle: (key: "size" | "color", current: string[], value: string) => void;
  onFlag: (key: string, value: boolean) => void;
  onPrice: (min: string | null, max: string | null) => void;
}) {
  const [low, setLow] = useState(min === null ? "" : String(min));
  const [high, setHigh] = useState(max === null ? "" : String(max));
  useEffect(() => {
    setLow(min === null ? "" : String(min));
    setHigh(max === null ? "" : String(max));
  }, [min, max]);

  function applyPrice(event: FormEvent) {
    event.preventDefault();
    let a = low.trim() ? Math.floor(toKobo(low) / 100) : null;
    let b = high.trim() ? Math.floor(toKobo(high) / 100) : null;
    if (a !== null && b !== null && a > b) [a, b] = [b, a];
    onPrice(a !== null && a > 0 ? String(a) : null, b !== null && b > 0 ? String(b) : null);
  }

  if (!facets) {
    return (
      <div aria-hidden="true">
        {[60, 85, 70, 50].map((width, index) => (
          <div key={index} className="skeleton skeleton--line" style={{ width: `${width}%`, height: "1.1rem", marginBottom: "1.1rem" }} />
        ))}
      </div>
    );
  }

  return (
    <div className="shop-filters">
      <Group title="Availability">
        {FLAGS.map(({ key, label }) => (
          <label key={key} className="check">
            <input type="checkbox" checked={flags[key]} onChange={(event) => onFlag(key, event.target.checked)} />
            <span>{label}</span>
          </label>
        ))}
      </Group>

      {facets.sizes.length > 0 && (
        <Group title="Size" count={sizes.length}>
          <div className="shop-sizes">
            {facets.sizes.map((size) => (
              <button
                key={size}
                type="button"
                className="shop-size"
                aria-pressed={sizes.includes(size)}
                aria-label={`Size ${size}`}
                onClick={() => onToggle("size", sizes, size)}
              >
                {size}
              </button>
            ))}
          </div>
        </Group>
      )}

      {facets.colors.length > 0 && (
        <Group title="Colour" count={colors.length}>
          <div className="shop-colors">
            {facets.colors.map((color) => (
              <button
                key={color.name}
                type="button"
                className="shop-color"
                aria-pressed={colors.includes(color.name)}
                onClick={() => onToggle("color", colors, color.name)}
              >
                <span className="shop-color__dot" style={{ background: color.hex }} aria-hidden="true" />
                {color.name}
              </button>
            ))}
          </div>
        </Group>
      )}

      {facets.price.max > 0 && (
        <Group title="Price">
          <form className="shop-price" onSubmit={applyPrice}>
            <label htmlFor={`${idPrefix}-min`} className="sr-only">
              Minimum price in naira
            </label>
            <div className="shop-price__box">
              <span aria-hidden="true">₦</span>
              <input
                id={`${idPrefix}-min`}
                inputMode="numeric"
                placeholder={fromKobo(facets.price.min)}
                value={low}
                onChange={(event) => setLow(event.target.value.replace(/[^\d]/g, ""))}
              />
            </div>
            <span aria-hidden="true">–</span>
            <label htmlFor={`${idPrefix}-max`} className="sr-only">
              Maximum price in naira
            </label>
            <div className="shop-price__box">
              <span aria-hidden="true">₦</span>
              <input
                id={`${idPrefix}-max`}
                inputMode="numeric"
                placeholder={fromKobo(facets.price.max)}
                value={high}
                onChange={(event) => setHigh(event.target.value.replace(/[^\d]/g, ""))}
              />
            </div>
            <button type="submit" className="shop-price__go">
              Apply
            </button>
          </form>
          <p className="shop-price__hint">
            {money(facets.price.min)} – {money(facets.price.max)} in this selection
          </p>
        </Group>
      )}
    </div>
  );
}
