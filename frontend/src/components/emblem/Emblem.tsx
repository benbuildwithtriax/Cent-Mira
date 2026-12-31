/**
 * The Cent Mira emblem: three figures around the monogram, with the wordmark beneath.
 *
 * The figures were traced from the founder's leather patch and the monogram and wordmark are the
 * brand's own logo artwork, so nothing here is redrawn. Everything is decorative unless it is given
 * a `label`, and takes the surrounding text colour.
 *
 *   Figure         one of the three figures, as line art
 *   Silhouette     one of the three figures, filled, as in the founder's pattern
 *   Sigil          the outlined monogram, as it is engraved in the emblem
 *   Emblem         the complete mark
 *   EmblemPatch    the complete mark on its clay leather label
 *   Watermark      one large, quiet figure behind a section
 *   EmblemPattern  the founder's repeat of figures and monograms
 *   FigureRule     a hairline divider with a figure at its centre
 *
 * `draw` makes the lines draw themselves the first time they scroll into view.
 */
import { useId, type CSSProperties } from "react";
import { useReveal } from "../../lib/hooks";
import { BORDER, FIGURES, MARK, MONOGRAM, PATCH, WORDMARK, type Box, type FigureName } from "./geometry";

export type { FigureName };

const SPRITE = "/brand/emblem/sprite.svg";
const ORDER: FigureName[] = ["left", "top", "right"];

type Shared = {
  className?: string;
  /** Leave empty when the artwork is decorative. */
  label?: string;
  /** Draw the lines in, once, when the artwork scrolls into view. */
  draw?: boolean;
};

const a11y = (label?: string) => (label ? { role: "img", "aria-label": label } : { "aria-hidden": true });

/** One piece of the emblem placed inside a larger drawing. `step` orders it in the reveal. */
function Piece({ id, box, step = 0, className = "" }: { id: string; box: Box; step?: number; className?: string }) {
  return (
    <use
      href={`${SPRITE}#${id}`}
      x={box.x}
      y={box.y}
      width={box.w}
      height={box.h}
      className={`emblem__piece ${className}`}
      style={{ "--step": step } as CSSProperties}
    />
  );
}

export function Figure({ name, className = "", label, draw }: Shared & { name: FigureName }) {
  const ref = useReveal<SVGSVGElement>();
  const { w, h } = FIGURES[name];
  return (
    <svg
      ref={draw ? ref : undefined}
      className={`figure figure--${name} ${draw ? "emblem-draw" : ""} ${className}`}
      viewBox={`0 0 ${w} ${h}`}
      {...a11y(label)}
    >
      <Piece id={`figure-${name}`} box={{ x: 0, y: 0, w, h }} />
    </svg>
  );
}

export function Silhouette({ name, className = "" }: { name: FigureName; className?: string }) {
  const { w, h } = FIGURES[name];
  return (
    <span
      className={`silhouette ${className}`}
      style={{ aspectRatio: `${w} / ${h}`, "--art": `url("/brand/emblem/silhouette-${name}.svg")` } as CSSProperties}
      aria-hidden="true"
    />
  );
}

export function Sigil({ className = "", label, draw }: Shared) {
  const ref = useReveal<SVGSVGElement>();
  const { w, h } = MONOGRAM;
  return (
    <svg ref={draw ? ref : undefined} className={`sigil ${draw ? "emblem-draw" : ""} ${className}`} viewBox={`0 0 ${w} ${h}`} {...a11y(label)}>
      <Piece id="monogram" box={{ x: 0, y: 0, w, h }} />
    </svg>
  );
}

/** The figures first, one at a time, then the monogram, then the wordmark. */
function Mark() {
  return (
    <>
      {ORDER.map((name, index) => (
        <Piece key={name} id={`figure-${name}`} box={FIGURES[name]} step={index} />
      ))}
      <Piece id="monogram" box={MONOGRAM} step={3} />
      <Piece id="wordmark" box={WORDMARK} step={4} className="emblem__piece--solid" />
    </>
  );
}

export function Emblem({ className = "", label, draw }: Shared) {
  const ref = useReveal<SVGSVGElement>();
  return (
    <svg
      ref={draw ? ref : undefined}
      className={`emblem ${draw ? "emblem-draw" : ""} ${className}`}
      viewBox={`${MARK.x} ${MARK.y} ${MARK.w} ${MARK.h}`}
      {...a11y(label)}
    >
      <Mark />
    </svg>
  );
}

/** The emblem as it is made: pressed into a clay leather label, inside its engraved border. */
export function EmblemPatch({ className = "", label, draw }: Shared) {
  const ref = useReveal<SVGSVGElement>();
  const grain = useId();
  return (
    <svg
      ref={draw ? ref : undefined}
      className={`patch ${draw ? "emblem-draw" : ""} ${className}`}
      viewBox={`${PATCH.x} ${PATCH.y} ${PATCH.w} ${PATCH.h}`}
      {...a11y(label)}
    >
      <defs>
        <filter id={grain} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035 0.05" numOctaves="3" seed="7" result="noise" />
          <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.1 0.78" />
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
      </defs>
      <rect className="patch__leather" x={PATCH.x} y={PATCH.y} width={PATCH.w} height={PATCH.h} rx="26" />
      <rect className="patch__grain" x={PATCH.x} y={PATCH.y} width={PATCH.w} height={PATCH.h} rx="26" filter={`url(#${grain})`} />
      <rect className="patch__border" x={BORDER.x} y={BORDER.y} width={BORDER.w} height={BORDER.h} />
      {/* The same artwork twice: a pale edge where the leather catches the light, then the ink. */}
      <g className="patch__lip" transform="translate(3 4)">
        <Mark />
      </g>
      <g className="patch__ink">
        <Mark />
      </g>
    </svg>
  );
}

/**
 * A single large figure set behind a section. The parent positions it (it is absolutely placed) and
 * sets its size and colour; `solid` uses the filled silhouette of the founder's pattern.
 */
export function Watermark({ name, className = "", solid, drift, draw }: {
  name: FigureName;
  className?: string;
  solid?: boolean;
  /** Let it move, almost imperceptibly. */
  drift?: boolean;
  draw?: boolean;
}) {
  const { w, h } = FIGURES[name];
  const classes = `watermark watermark--${name} ${drift ? "watermark--drift" : ""} ${className}`;
  if (solid) return <Silhouette name={name} className={classes} />;
  return (
    <span className={classes} style={{ aspectRatio: `${w} / ${h}` }} aria-hidden="true">
      <Figure name={name} draw={draw} />
    </span>
  );
}

export function EmblemPattern({ className = "" }: { className?: string }) {
  return <div className={`emblem-pattern ${className}`} aria-hidden="true" />;
}

export function FigureRule({ name, className = "" }: { name: FigureName; className?: string }) {
  return (
    <div className={`figure-rule ${className}`} aria-hidden="true">
      <Figure name={name} draw />
    </div>
  );
}
