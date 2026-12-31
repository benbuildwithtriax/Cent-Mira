import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { discountPercent, money } from "../lib/format";
import { useEscape, useLockBodyScroll, useReveal } from "../lib/hooks";
import { Figure } from "./emblem/Emblem";
import { Icon } from "./Icon";

/* ------------------------------------------------------------------ buttons */
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "clay" | "ghost" | "light" | "ghost-light" | "danger";
  size?: "sm" | "md" | "lg";
  block?: boolean;
  loading?: boolean;
}

export function Button({ variant = "primary", size = "md", block, loading, className = "", children, disabled, ...rest }: ButtonProps) {
  const classes = ["btn", variant !== "primary" && `btn--${variant}`, size !== "md" && `btn--${size}`, block && "btn--block", className]
    .filter(Boolean)
    .join(" ");
  return (
    <button type="button" className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading && <span className="spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function ButtonLink({ to, variant = "primary", size = "md", block, className = "", children }: {
  to: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  block?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const classes = ["btn", variant !== "primary" && `btn--${variant}`, size !== "md" && `btn--${size}`, block && "btn--block", className]
    .filter(Boolean)
    .join(" ");
  return (
    <Link to={to} className={classes}>
      {children}
    </Link>
  );
}

export function ArrowLink({ to, children, className = "" }: { to: string; children: ReactNode; className?: string }) {
  return (
    <Link to={to} className={`arrow-link ${className}`}>
      {children}
      <Icon name="arrow" size="sm" />
    </Link>
  );
}

/* -------------------------------------------------------------------- forms */
interface FieldShell {
  label: string;
  error?: string | null;
  hint?: ReactNode;
  optional?: boolean;
  className?: string;
}

function Shell({ id, label, error, hint, optional, className = "", children }: FieldShell & { id: string; children: ReactNode }) {
  return (
    <div className={`field ${className}`}>
      <label className="field__label" htmlFor={id}>
        <span>{label}</span>
        {optional && <span className="muted">Optional</span>}
      </label>
      {children}
      {error ? (
        <p className="field__error" id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : (
        hint && (
          <p className="field__hint" id={`${id}-hint`}>
            {hint}
          </p>
        )
      )}
    </div>
  );
}

function describe(id: string, error?: string | null, hint?: ReactNode) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}

export function Field({ label, error, hint, optional, className, ...rest }: FieldShell & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId();
  const id = rest.id || auto;
  return (
    <Shell id={id} label={label} error={error} hint={hint} optional={optional} className={className}>
      <input className="input" id={id} aria-invalid={error ? true : undefined} aria-describedby={describe(id, error, hint)} {...rest} />
    </Shell>
  );
}

export function SelectField({ label, error, hint, optional, className, children, ...rest }: FieldShell & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId();
  const id = rest.id || auto;
  return (
    <Shell id={id} label={label} error={error} hint={hint} optional={optional} className={className}>
      <select className="select" id={id} aria-invalid={error ? true : undefined} aria-describedby={describe(id, error, hint)} {...rest}>
        {children}
      </select>
    </Shell>
  );
}

export function TextField({ label, error, hint, optional, className, ...rest }: FieldShell & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId();
  const id = rest.id || auto;
  return (
    <Shell id={id} label={label} error={error} hint={hint} optional={optional} className={className}>
      <textarea className="textarea" id={id} aria-invalid={error ? true : undefined} aria-describedby={describe(id, error, hint)} {...rest} />
    </Shell>
  );
}

/* ------------------------------------------------------------------ display */
export function Price({ price, compareAt, className = "" }: { price: number; compareAt?: number | null; className?: string }) {
  const off = discountPercent(price, compareAt ?? null);
  return (
    <span className={className}>
      {off > 0 && (
        <>
          <span className="sr-only">Was </span>
          <span className="price-was">{money(compareAt)}</span>
          <span className="sr-only">, now </span>
        </>
      )}
      <span className={off > 0 ? "price-now--sale" : undefined}>{money(price)}</span>
    </span>
  );
}

const STAR = "m12 3 2.7 5.8 6.3.8-4.6 4.4 1.2 6.300L12 17.2l-5.600 3.100 1.200-6.300L3 9.6l6.300-.8L12 3Z";

export function Stars({ value, label }: { value: number; label?: string }) {
  const rounded = Math.round(value);
  return (
    <span className="stars" role="img" aria-label={label || `${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <svg key={star} viewBox="0 0 24 24" className={star <= rounded ? "" : "is-empty"} aria-hidden="true">
          <path d={STAR} fill="currentColor" />
        </svg>
      ))}
    </span>
  );
}

const PILL_TONE: Record<string, string> = {
  // order
  pending: "warn",
  confirmed: "good",
  on_hold: "clay",
  completed: "dark",
  cancelled: "bad",
  // payment
  paid: "good",
  failed: "bad",
  refund_pending: "clay",
  refunded: "",
  // fulfilment
  unfulfilled: "warn",
  packed: "clay",
  shipped: "good",
  delivered: "dark",
  // catalogue
  active: "good",
  draft: "warn",
  archived: "",
  approved: "good",
  rejected: "bad",
};

export function StatusPill({ status, label }: { status: string; label?: string }) {
  const tone = PILL_TONE[status];
  return <span className={`pill ${tone ? `pill--${tone}` : ""}`}>{label || status.replace(/_/g, " ")}</span>;
}

export function Stepper({ value, min = 1, max = 20, onChange, small, label = "Quantity", disabled }: {
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
  small?: boolean;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <div className={`stepper ${small ? "stepper--sm" : ""}`} role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(value - 1)} disabled={disabled || value <= min} aria-label="Decrease quantity">
        <Icon name="minus" size="sm" />
      </button>
      <output aria-live="polite">{value}</output>
      <button type="button" onClick={() => onChange(value + 1)} disabled={disabled || value >= max} aria-label="Increase quantity">
        <Icon name="plus" size="sm" />
      </button>
    </div>
  );
}

export function Crumbs({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="crumbs">
        {items.map((item, index) => (
          <li key={index} aria-current={index === items.length - 1 ? "page" : undefined}>
            {item.to ? <Link to={item.to}>{item.label}</Link> : item.label}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function Pager({ page, pages, onChange }: { page: number; pages: number; onChange: (page: number) => void }) {
  if (pages <= 1) return null;
  const numbers = Array.from({ length: pages }, (_, index) => index + 1).filter(
    (n) => n === 1 || n === pages || Math.abs(n - page) <= 1,
  );
  return (
    <nav className="pager" aria-label="Pagination">
      <button type="button" onClick={() => onChange(page - 1)} disabled={page <= 1} aria-label="Previous page">
        <Icon name="arrow-left" size="sm" />
      </button>
      {numbers.map((n, index) => (
        <span key={n} style={{ display: "contents" }}>
          {index > 0 && n - numbers[index - 1] > 1 && <span aria-hidden="true">…</span>}
          <button type="button" onClick={() => onChange(n)} aria-current={n === page ? "page" : undefined} aria-label={`Page ${n}`}>
            {n}
          </button>
        </span>
      ))}
      <button type="button" onClick={() => onChange(page + 1)} disabled={page >= pages} aria-label="Next page">
        <Icon name="arrow" size="sm" />
      </button>
    </nav>
  );
}

/** `page` makes the title the page's main heading, for screens that show nothing else. */
export function Empty({ title, children, action, page, media }: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  page?: boolean;
  /** A small photograph shown in place of the plain mark. */
  media?: ReactNode;
}) {
  const Heading = page ? "h1" : "h2";
  return (
    <div className="empty">
      {media ? (
        <div className="empty__media">{media}</div>
      ) : (
        <div className="empty__mark" aria-hidden="true">
          <Figure name="right" />
        </div>
      )}
      <Heading className="display display--s">{title}</Heading>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="loading-block" role="status">
      <span className="spinner" aria-hidden="true" />
      <span className="sr-only">{label}…</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <Empty title="Something came unstitched" action={onRetry && <Button variant="ghost" onClick={onRetry}>Try again</Button>}>
      {message || "We could not load this just now."}
    </Empty>
  );
}

/** Fades and lifts its children into place the first time they scroll into view. */
export function Reveal({ children, delay = 0, className = "", clip, as: Tag = "div" }: {
  children: ReactNode;
  delay?: number;
  className?: string;
  clip?: boolean;
  as?: "div" | "section" | "li" | "article" | "figure";
}) {
  const ref = useReveal<HTMLDivElement>();
  const Element = Tag as "div";
  return (
    <Element ref={ref} className={`${clip ? "reveal-clip" : "reveal"} ${className}`} style={{ ["--delay" as string]: `${delay}ms` }}>
      {children}
    </Element>
  );
}

/* ----------------------------------------------------------------- overlays */
function useFocusTrap(active: boolean) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!active || !ref.current) return;
    const panel = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    const focusable = () =>
      Array.from(
        panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'),
      ).filter((node) => node.offsetParent !== null || node === document.activeElement);
    const first = panel.querySelector<HTMLElement>("[data-autofocus]") || focusable()[0] || panel;
    first.focus({ preventScroll: true });

    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const nodes = focusable();
      if (!nodes.length) return;
      const [head, tail] = [nodes[0], nodes[nodes.length - 1]];
      if (event.shiftKey && document.activeElement === head) {
        event.preventDefault();
        tail.focus();
      } else if (!event.shiftKey && document.activeElement === tail) {
        event.preventDefault();
        head.focus();
      }
    };
    panel.addEventListener("keydown", onKey);
    return () => {
      panel.removeEventListener("keydown", onKey);
      previous?.focus?.({ preventScroll: true });
    };
  }, [active]);
  return ref;
}

/** Slide-in side panel: modal semantics, focus trap, Escape and scrim to close. */
export function Drawer({ open, onClose, title, side = "right", children, footer, labelledBy }: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  side?: "left" | "right";
  children: ReactNode;
  footer?: ReactNode;
  labelledBy?: string;
}) {
  const auto = useId();
  const titleId = labelledBy || auto;
  const ref = useFocusTrap(open);
  useLockBodyScroll(open);
  useEscape(open, onClose);
  if (!open) return null;
  return createPortal(
    <>
      <div className="scrim" onClick={onClose} aria-hidden="true" />
      <div ref={ref} className={`drawer ${side === "left" ? "drawer--left" : ""}`} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="drawer__head">
          <h2 className="drawer__title" id={titleId}>
            {title}
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </div>
        <div className="drawer__body">{children}</div>
        {footer && <div className="drawer__foot">{footer}</div>}
      </div>
    </>,
    document.body,
  );
}

export function Modal({ open, onClose, title, children, footer, width }: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}) {
  const titleId = useId();
  const ref = useFocusTrap(open);
  useLockBodyScroll(open);
  useEscape(open, onClose);
  if (!open) return null;
  return createPortal(
    <>
      <div className="scrim" onClick={onClose} aria-hidden="true" />
      <div className="modal">
        <div
          ref={ref}
          className="modal__panel"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          style={width ? { ["--modal-w" as string]: `${width}px` } : undefined}
        >
          <div className="modal__head">
            <h2 className="drawer__title" id={titleId}>
              {title}
            </h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <Icon name="close" />
            </button>
          </div>
          <div className="modal__body">{children}</div>
          {footer && <div className="modal__foot">{footer}</div>}
        </div>
      </div>
    </>,
    document.body,
  );
}
