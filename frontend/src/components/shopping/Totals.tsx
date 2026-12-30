import { money } from "../../lib/format";

/** Price breakdown used by the bag, checkout and order pages. `shipping` null means not chosen yet. */
export function Totals({ subtotal, discount, couponCode, shipping, total, shippingHint = "Calculated at checkout" }: {
  subtotal: number;
  discount: number;
  couponCode?: string | null;
  shipping: number | null;
  total: number;
  shippingHint?: string;
}) {
  return (
    <dl className="dl">
      <dt>Subtotal</dt>
      <dd>{money(subtotal)}</dd>
      {discount > 0 && (
        <>
          <dt>Discount{couponCode ? ` (${couponCode})` : ""}</dt>
          <dd className="totals__discount">−{money(discount)}</dd>
        </>
      )}
      <dt>Delivery</dt>
      <dd>{shipping === null ? shippingHint : shipping === 0 ? "Free" : money(shipping)}</dd>
      <dt className="dl__total">{shipping === null ? "Estimated total" : "Total"}</dt>
      <dd className="dl__total">{money(total)}</dd>
    </dl>
  );
}
