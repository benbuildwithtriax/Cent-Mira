/**
 * The Cent Mira logo, drawn from the founder's own artwork (see /public/brand/logo).
 * It is painted with a CSS mask so it takes the surrounding text colour.
 *   wordmark  CENT MIRA lettering
 *   lockup    CENT [monogram] MIRA
 *   monogram  the MC arch
 */
export function Logo({ variant = "wordmark", className = "", label }: {
  variant?: "wordmark" | "lockup" | "monogram";
  className?: string;
  /** Leave empty when the logo is decorative or sits inside a labelled link. */
  label?: string;
}) {
  return label ? (
    <span className={`logo logo--${variant} ${className}`} role="img" aria-label={label} />
  ) : (
    <span className={`logo logo--${variant} ${className}`} aria-hidden="true" />
  );
}

/** The clay / cream / green flag that sits in the corner of the brand's artwork. */
export function Stripes({ className = "" }: { className?: string }) {
  return (
    <span className={`stripes ${className}`} aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}
