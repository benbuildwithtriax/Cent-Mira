/** Building blocks shared by every back-office screen. */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Icon } from "../components/Icon";
import { Button, Empty, Loading, Modal } from "../components/ui";
import { useToast } from "../context/toast";
import { api, ApiError, type ApiResult } from "../lib/api";
import type { UploadResult } from "./types";

/* ------------------------------------------------------------------ numbers */
const compact = new Intl.NumberFormat("en-NG", { notation: "compact", maximumFractionDigits: 1 });
const plain = new Intl.NumberFormat("en-NG");

/** 1284 -> "1,284", 12900 -> "12.9K" */
export function compactNumber(value: number): string {
  return Math.abs(value) < 10000 ? plain.format(value) : compact.format(value);
}

/** Kobo -> "₦4.2M" / "₦54,000" for tiles and axes. */
export function compactMoney(kobo: number): string {
  return "₦" + compactNumber(Math.round(kobo / 100));
}

export function number(value: number): string {
  return plain.format(value);
}

/** ISO timestamp -> value for <input type="datetime-local"> (local time). */
export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** datetime-local value -> UTC ISO string the API stores. */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/* ------------------------------------------------------------------- layout */
export function PageHead({ title, kicker, back, actions, children }: {
  title: ReactNode;
  kicker?: ReactNode;
  back?: { to: string; label: string };
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="adm-head">
      <div className="adm-head__text">
        {back && (
          <Link to={back.to} className="adm-back">
            <Icon name="arrow-left" size="sm" /> {back.label}
          </Link>
        )}
        {kicker && <p className="adm-kicker">{kicker}</p>}
        <h1 className="adm-title">{title}</h1>
        {children && <div className="adm-head__sub">{children}</div>}
      </div>
      {actions && <div className="adm-head__actions">{actions}</div>}
    </header>
  );
}

export function Card({ title, action, children, className = "", flush }: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  flush?: boolean;
}) {
  return (
    <section className={`adm-card ${flush ? "adm-card--flush" : ""} ${className}`}>
      {(title || action) && (
        <div className="adm-card__head">
          {title && <h2 className="adm-card__title">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/* --------------------------------------------------------------- url state */
/** List filters live in the query string so views can be linked, reloaded and navigated back to. */
export function useParams() {
  const [params, setParams] = useSearchParams();
  const get = useCallback((key: string, fallback = "") => params.get(key) ?? fallback, [params]);
  const set = useCallback(
    (patch: Record<string, string | number | null | undefined>, keepPage = false) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (!keepPage) next.delete("page");
          Object.entries(patch).forEach(([key, value]) => {
            if (value === null || value === undefined || value === "") next.delete(key);
            else next.set(key, String(value));
          });
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  return { params, get, set, page: Math.max(1, Number(params.get("page")) || 1) };
}

/* ------------------------------------------------------------------ toolbar */
export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="adm-toolbar">{children}</div>;
}

export function SearchBox({ value, onChange, placeholder = "Search" }: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const [text, setText] = useState(value);
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text === value) return;
    const timer = window.setTimeout(() => latest.current(text.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [text, value]);
  return (
    <label className="adm-search">
      <Icon name="search" size="sm" />
      <span className="sr-only">{placeholder}</span>
      <input type="search" value={text} placeholder={placeholder} onChange={(event) => setText(event.target.value)} />
    </label>
  );
}

export function FilterSelect({ label, value, onChange, options }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="adm-filter">
      <span className="adm-filter__label">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Segmented({ label, value, onChange, options }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; count?: number }[];
}) {
  return (
    <div className="adm-seg" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>
          {option.label}
          {option.count ? <span className="adm-seg__count">{option.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------- table */
export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
  align?: "right";
  /** Shown as the card heading when the table stacks on small screens. */
  primary?: boolean;
  /** Hide the label on small screens (for action cells). */
  bare?: boolean;
}

/**
 * A table on wide screens; below 760px every row becomes a labelled card,
 * so nothing scrolls sideways and nothing is cut off.
 */
export function DataTable<T>({ columns, rows, rowKey, loading, empty, caption, dim }: {
  columns: Column<T>[];
  rows: T[] | null;
  rowKey: (row: T) => string | number;
  loading?: boolean;
  empty?: ReactNode;
  caption: string;
  dim?: (row: T) => boolean;
}) {
  if (!rows) return loading ? <Loading /> : null;
  if (!rows.length) return <div className="adm-empty">{empty || <Empty title="Nothing here yet" />}</div>;
  return (
    <div className={`adm-table-wrap ${loading ? "is-busy" : ""}`}>
      <table className="adm-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.header} scope="col" className={column.align === "right" ? "is-right" : undefined}>
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className={dim?.(row) ? "is-dim" : undefined}>
              {columns.map((column) => (
                <td
                  key={column.header}
                  data-label={column.bare || column.primary ? undefined : column.header}
                  className={[column.align === "right" && "is-right", column.primary && "is-primary", column.bare && "is-bare"].filter(Boolean).join(" ") || undefined}
                >
                  <div className="adm-cell">{column.cell(row)}</div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Thumb({ src, alt = "" }: { src?: string | null; alt?: string }) {
  return src ? <img className="adm-thumb" src={src} alt={alt} loading="lazy" /> : <span className="adm-thumb adm-thumb--empty" aria-hidden="true" />;
}

/* ------------------------------------------------------------------ actions */
/** Runs a write, toasts the outcome, and reports field errors back to the form. */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(
    async <T,>(key: string, action: () => Promise<ApiResult<T>>, onError?: (error: ApiError) => void): Promise<ApiResult<T> | undefined> => {
      setBusy(key);
      try {
        const result = await action();
        if (result.message) toast.success(result.message);
        return result;
      } catch (error) {
        const apiError = error instanceof ApiError ? error : new ApiError(0, "error", "Something went wrong.");
        onError?.(apiError);
        const firstField = Object.values(apiError.fields)[0];
        toast.error(firstField && apiError.code === "validation_error" ? `${apiError.message} ${firstField}` : apiError.message);
        return undefined;
      } finally {
        setBusy(null);
      }
    },
    [toast],
  );
  return { run, busy };
}

interface ConfirmOptions {
  title: string;
  body: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
}

/** Promise-based confirmation dialog for destructive or irreversible actions. */
export function useConfirm() {
  const [state, setState] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);
  const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => setState({ ...options, resolve })), []);
  const close = (ok: boolean) => {
    state?.resolve(ok);
    setState(null);
  };
  const dialog = (
    <Modal
      open={Boolean(state)}
      onClose={() => close(false)}
      title={state?.title}
      width={460}
      footer={
        <div className="adm-modal-actions">
          <Button variant="ghost" onClick={() => close(false)}>
            Keep as is
          </Button>
          <Button variant={state?.danger === false ? "primary" : "danger"} onClick={() => close(true)} data-autofocus>
            {state?.confirmLabel || "Confirm"}
          </Button>
        </div>
      }
    >
      <div className="adm-confirm">{state?.body}</div>
    </Modal>
  );
  return { confirm, dialog };
}

/* -------------------------------------------------------------------- forms */
export function Toggle({ label, checked, onChange, hint, disabled }: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  hint?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="adm-toggle">
      <button
        type="button"
        role="switch"
        id={id}
        aria-checked={checked}
        className="adm-switch"
        disabled={disabled}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
      <label htmlFor={id}>
        {label}
        {hint && <small>{hint}</small>}
      </label>
    </div>
  );
}

/** Naira amount input (the API stores kobo; conversion happens when saving). */
export function MoneyField({ label, value, onChange, error, hint, optional, required }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
  hint?: ReactNode;
  optional?: boolean;
  required?: boolean;
}) {
  const id = useId();
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        <span>{label}</span>
        {optional && <span className="muted">Optional</span>}
      </label>
      <div className="adm-money">
        <span aria-hidden="true">₦</span>
        <input
          id={id}
          className="input"
          inputMode="decimal"
          value={value}
          required={required}
          aria-invalid={error ? true : undefined}
          onChange={(event) => onChange(event.target.value.replace(/[^0-9.]/g, ""))}
        />
      </div>
      {error ? <p className="field__error">{error}</p> : hint && <p className="field__hint">{hint}</p>}
    </div>
  );
}

/** Upload an image (re-encoded server-side) or paste an https address. */
export function ImageField({ label, value, onChange, error }: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  error?: string | null;
}) {
  const id = useId();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append("image", file);
      const result = await api.upload<UploadResult>("/admin/uploads", form);
      onChange(result.data.url);
      toast.success("Image uploaded.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        <span>{label}</span>
      </label>
      <div className="adm-imagefield">
        {value ? <img src={value} alt="" className="adm-imagefield__preview" /> : <span className="adm-imagefield__preview adm-thumb--empty" aria-hidden="true" />}
        <div className="adm-imagefield__controls">
          <input id={id} className="input" value={value} placeholder="/media/… or https://…" onChange={(event) => onChange(event.target.value)} aria-invalid={error ? true : undefined} />
          <label className={`btn btn--ghost btn--sm ${busy ? "is-disabled" : ""}`}>
            <Icon name="upload" size="sm" /> {busy ? "Uploading…" : "Upload image"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={busy}
              onChange={(event) => {
                void upload(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
        </div>
      </div>
      {error && <p className="field__error">{error}</p>}
    </div>
  );
}

/** Pick any number of Nigerian states; empty means "everywhere". */
export function StatePicker({ label, states, value, onChange, emptyLabel }: {
  label: string;
  states: string[];
  value: string[];
  onChange: (value: string[]) => void;
  emptyLabel: string;
}) {
  const toggle = (state: string) => onChange(value.includes(state) ? value.filter((s) => s !== state) : [...value, state]);
  return (
    <fieldset className="adm-states">
      <legend className="field__label">
        <span>{label}</span>
        <span className="muted">{value.length ? `${value.length} selected` : emptyLabel}</span>
      </legend>
      <div className="adm-states__grid">
        {states.map((state) => (
          <label key={state} className="check">
            <input type="checkbox" checked={value.includes(state)} onChange={() => toggle(state)} />
            <span>{state}</span>
          </label>
        ))}
      </div>
      {value.length > 0 && (
        <button type="button" className="link adm-states__clear" onClick={() => onChange([])}>
          Clear selection
        </button>
      )}
    </fieldset>
  );
}

export function ExportLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="btn btn--ghost btn--sm" href={href} download>
      <Icon name="download" size="sm" /> {children}
    </a>
  );
}

export function Pill({ tone, children }: { tone?: "good" | "warn" | "bad" | "clay" | "dark"; children: ReactNode }) {
  return <span className={`pill ${tone ? `pill--${tone}` : ""}`}>{children}</span>;
}
