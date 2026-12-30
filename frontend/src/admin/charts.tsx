/**
 * Hand-rolled SVG charts for the dashboard. Rules they follow:
 * one measure and one axis per chart, a single hue per chart (identity is never
 * carried by colour), thin marks, hairline grid, a crosshair/tooltip that is also
 * reachable from the keyboard, and a table view of the same numbers.
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";

/* ------------------------------------------------------------------ helpers */
function niceStep(rough: number): number {
  if (rough <= 0) return 1;
  const power = Math.pow(10, Math.floor(Math.log10(rough)));
  const unit = rough / power;
  const nice = unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 2.5 ? 2.5 : unit <= 5 ? 5 : 10;
  return nice * power;
}

function scaleFor(max: number, integer: boolean) {
  let step = niceStep(Math.max(max, integer ? 4 : 1) / 4);
  if (integer) step = Math.max(1, Math.ceil(step));
  const top = Math.max(step, Math.ceil(max / step) * step);
  const ticks: number[] = [];
  for (let value = 0; value <= top + step / 2; value += step) ticks.push(value);
  return { top, ticks };
}

const dayFormat = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", timeZone: "UTC" });
const longDayFormat = new Intl.DateTimeFormat("en-NG", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dayLabel = (date: string) => dayFormat.format(new Date(date + "T00:00:00Z"));
const longDayLabel = (date: string) => longDayFormat.format(new Date(date + "T00:00:00Z"));

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    setWidth(node.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => setWidth(entries[0].contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/* -------------------------------------------------------------- time series */
export interface SeriesPoint {
  date: string;
  value: number;
}

export function TimeSeries({ points, kind, label, format, axisFormat, integer = false, tone = "clay", height = 240 }: {
  points: SeriesPoint[];
  kind: "line" | "column";
  /** What is being measured, e.g. "Revenue". Used in the tooltip, table and accessible name. */
  label: string;
  format: (value: number) => string;
  axisFormat: (value: number) => string;
  integer?: boolean;
  tone?: "clay" | "forest";
  height?: number;
}) {
  const [wrap, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const clip = useId();
  const count = points.length;
  const max = Math.max(0, ...points.map((point) => point.value));
  const total = points.reduce((sum, point) => sum + point.value, 0);
  const { top, ticks } = useMemo(() => scaleFor(max, integer), [max, integer]);

  const margin = { top: 18, right: 14, bottom: 26, left: 46 };
  const plotW = Math.max(10, width - margin.left - margin.right);
  const plotH = height - margin.top - margin.bottom;
  const band = plotW / Math.max(1, count);
  const x = (index: number) => (kind === "column" ? margin.left + band * (index + 0.5) : margin.left + (count > 1 ? (plotW * index) / (count - 1) : plotW / 2));
  const y = (value: number) => margin.top + plotH - (value / top) * plotH;

  const everyNth = Math.max(1, Math.ceil(count / Math.max(2, Math.floor(plotW / 78))));
  const peak = max > 0 ? points.findIndex((point) => point.value === max) : -1;

  function locate(event: PointerEvent<SVGRectElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const offset = event.clientX - box.left;
    const index = kind === "column" ? Math.floor(offset / band) : Math.round((offset / plotW) * (count - 1));
    setActive(Math.min(count - 1, Math.max(0, index)));
  }

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    if (!count) return;
    const current = active ?? count - 1;
    if (event.key === "ArrowLeft") setActive(Math.max(0, current - 1));
    else if (event.key === "ArrowRight") setActive(Math.min(count - 1, current + 1));
    else if (event.key === "Home") setActive(0);
    else if (event.key === "End") setActive(count - 1);
    else if (event.key === "Escape") setActive(null);
    else return;
    event.preventDefault();
  }

  const line = points.map((point, index) => `${index ? "L" : "M"}${x(index).toFixed(1)} ${y(point.value).toFixed(1)}`).join(" ");
  const area = count ? `${line} L${x(count - 1).toFixed(1)} ${y(0)} L${x(0).toFixed(1)} ${y(0)} Z` : "";
  const barW = Math.min(24, Math.max(2, band - 2));
  const focus = active !== null ? points[active] : null;
  const tipLeft = focus ? Math.min(Math.max(x(active!), 84), Math.max(84, width - 84)) : 0;

  return (
    <div className={`adm-chart adm-chart--${tone}`}>
      <div
        ref={wrap}
        className="adm-chart__plot"
        style={{ height }}
        tabIndex={0}
        role="group"
        aria-label={`${label} by day, ${count} days, total ${format(total)}. Use the left and right arrow keys to read each day.`}
        onKeyDown={onKey}
        onFocus={() => active === null && count && setActive(count - 1)}
        onBlur={() => setActive(null)}
      >
        {width > 0 && (
          <svg width={width} height={height} role="presentation">
            <defs>
              <clipPath id={clip}>
                <rect x={margin.left} y={margin.top - 4} width={plotW} height={plotH + 4} />
              </clipPath>
            </defs>
            {ticks.map((tick) => (
              <g key={tick}>
                <line className={tick === 0 ? "adm-chart__axis" : "adm-chart__grid"} x1={margin.left} x2={width - margin.right} y1={y(tick)} y2={y(tick)} />
                <text className="adm-chart__tick" x={margin.left - 8} y={y(tick)} dy="0.32em" textAnchor="end">
                  {axisFormat(tick)}
                </text>
              </g>
            ))}
            {points.map((point, index) =>
              index % everyNth === 0 ? (
                <text key={point.date} className="adm-chart__tick" x={x(index)} y={height - 7} textAnchor={index === 0 && kind === "line" ? "start" : "middle"}>
                  {dayLabel(point.date)}
                </text>
              ) : null,
            )}

            {kind === "line" ? (
              <g clipPath={`url(#${clip})`}>
                <path className="adm-chart__area" d={area} />
                <path className="adm-chart__line" d={line} />
              </g>
            ) : (
              points.map((point, index) => {
                if (point.value <= 0) return null;
                const barTop = y(point.value);
                const barH = y(0) - barTop;
                const radius = Math.min(4, barW / 2, barH);
                const left = x(index) - barW / 2;
                return (
                  <path
                    key={point.date}
                    className={`adm-chart__bar ${active === index ? "is-active" : ""}`}
                    d={`M${left} ${y(0)} V${barTop + radius} Q${left} ${barTop} ${left + radius} ${barTop} H${left + barW - radius} Q${left + barW} ${barTop} ${left + barW} ${barTop + radius} V${y(0)} Z`}
                  />
                );
              })
            )}

            {peak >= 0 && active === null && (
              <text className="adm-chart__label" x={Math.min(Math.max(x(peak), margin.left + 30), width - margin.right - 30)} y={y(max) - 8} textAnchor="middle">
                {format(max)}
              </text>
            )}

            {focus && (
              <g>
                <line className="adm-chart__cross" x1={x(active!)} x2={x(active!)} y1={margin.top} y2={y(0)} />
                {kind === "line" && <circle className="adm-chart__dot" cx={x(active!)} cy={y(focus.value)} r={5} />}
              </g>
            )}
            <rect
              x={margin.left}
              y={margin.top}
              width={plotW}
              height={plotH}
              fill="transparent"
              onPointerMove={locate}
              onPointerDown={locate}
              onPointerLeave={() => setActive(null)}
            />
          </svg>
        )}
        {focus && (
          <div className="adm-tip" style={{ left: tipLeft }} role="status">
            <strong>{format(focus.value)}</strong>
            <span>
              <i className="adm-tip__key" aria-hidden="true" /> {label}
            </span>
            <span className="adm-tip__date">{longDayLabel(focus.date)}</span>
          </div>
        )}
      </div>
      <details className="adm-chart__table">
        <summary>View as table</summary>
        <div className="adm-chart__scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Day</th>
                <th scope="col">{label}</th>
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.date}>
                  <th scope="row">{longDayLabel(point.date)}</th>
                  <td>{format(point.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/* ----------------------------------------------------------------- bar list */
export interface BarRow {
  key: string | number;
  label: ReactNode;
  value: number;
  /** Extra context shown on hover and keyboard focus. */
  detail?: string;
  to?: string;
}

/** Ranked horizontal bars: label on the left, one number at the tip. */
export function BarList({ rows, format, tone = "forest", empty }: {
  rows: BarRow[];
  format: (value: number) => string;
  tone?: "clay" | "forest";
  empty: string;
}) {
  const max = Math.max(0, ...rows.map((row) => row.value));
  if (!rows.length || max <= 0) return <p className="adm-muted">{empty}</p>;
  return (
    <ol className={`adm-bars adm-bars--${tone}`}>
      {rows.map((row) => (
        <li key={row.key} className="adm-bars__row" tabIndex={0}>
          <span className="adm-bars__label">{row.to ? <Link to={row.to}>{row.label}</Link> : row.label}</span>
          <span className="adm-bars__value">{format(row.value)}</span>
          <span className="adm-bars__track" aria-hidden="true">
            {row.value > 0 && <span className="adm-bars__fill" style={{ width: `${Math.max(1.5, (row.value / max) * 100)}%` }} />}
          </span>
          {row.detail && <span className="adm-bars__detail">{row.detail}</span>}
        </li>
      ))}
    </ol>
  );
}

/* ---------------------------------------------------------------- stat tile */
export function StatTile({ label, value, change, period, hero, hint, to }: {
  label: string;
  value: string;
  /** Percent change against the previous period; null when there is nothing to compare with. */
  change?: number | null;
  period?: string;
  hero?: boolean;
  hint?: ReactNode;
  to?: string;
}) {
  const body = (
    <>
      <p className="adm-stat__label">{label}</p>
      <p className="adm-stat__value">{value}</p>
      {change !== undefined &&
        (change === null ? (
          <p className="adm-stat__delta">No earlier period to compare</p>
        ) : (
          <p className={`adm-stat__delta ${change > 0 ? "is-up" : change < 0 ? "is-down" : ""}`}>
            <span aria-hidden="true">{change > 0 ? "▲" : change < 0 ? "▼" : "■"}</span>
            <strong>
              {change > 0 ? "+" : ""}
              {change}%
            </strong>{" "}
            {period}
          </p>
        ))}
      {hint && <p className="adm-stat__hint">{hint}</p>}
    </>
  );
  const className = `adm-stat ${hero ? "adm-stat--hero" : ""}`;
  return to ? (
    <Link to={to} className={`${className} adm-stat--link`}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}
