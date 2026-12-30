import { useState, type CSSProperties } from "react";
import type { ImageData } from "../lib/types";

interface Props {
  image?: ImageData | null;
  /** Plain URL alternative to `image` (collections, hero, order items). */
  src?: string | null;
  alt: string;
  /** CSS `sizes` hint so the browser picks the smallest rendition that will look sharp. */
  sizes?: string;
  ratio?: string;
  eager?: boolean;
  arch?: boolean;
  className?: string;
  style?: CSSProperties;
}

/** Seed and uploaded images come in fixed widths named `-480`, `-960`, `-1280`/`-1600`. */
function srcSetFrom(image?: ImageData | null, src?: string | null): string | undefined {
  if (image?.sizes && Object.keys(image.sizes).length) {
    return Object.entries(image.sizes)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([width, url]) => `${url} ${width}w`)
      .join(", ");
  }
  const match = src?.match(/^(\/media\/seed\/.+)-(480|960|1280)\.webp$/);
  if (match) return [480, 960, 1280].map((width) => `${match[1]}-${width}.webp ${width}w`).join(", ");
  return undefined;
}

/**
 * Responsive, lazy image inside a fixed-ratio box (no layout shift).
 * If the file is missing or fails to load, a branded tile is shown instead.
 */
export function Img({ image, src, alt, sizes = "(min-width: 900px) 33vw, 50vw", ratio, eager, arch, className = "", style }: Props) {
  const url = image?.url || src || "";
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(!url);

  return (
    <div
      className={`media ${arch ? "media--arch" : ""} ${className}`}
      style={{ ...(ratio ? ({ "--ratio": ratio } as CSSProperties) : {}), ...style }}
    >
      {failed ? (
        <div className="media__fallback" role="img" aria-label={alt || "Cent Mira"}>
          <span aria-hidden="true">cm</span>
        </div>
      ) : (
        <img
          src={url}
          srcSet={srcSetFrom(image, src)}
          sizes={sizes}
          alt={alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          // React 19 forwards this to the browser as a preload priority hint.
          fetchPriority={eager ? "high" : "auto"}
          className={loaded ? "is-loaded" : ""}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          ref={(node) => {
            if (node?.complete && node.naturalWidth > 0 && !loaded) setLoaded(true);
          }}
        />
      )}
    </div>
  );
}
