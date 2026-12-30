import { Link } from "react-router-dom";
import { Icon } from "../../components/Icon";
import { StatusPill } from "../../components/ui";
import { FULFILMENT_STATUS_LABEL, formatDate, money, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL, plural } from "../../lib/format";
import type { OrderSummary } from "../../lib/types";

/** What a customer most needs to know about an order, in one pill. */
function headlineStatus(order: OrderSummary): { status: string; label: string } {
  if (order.status === "cancelled") return { status: "cancelled", label: ORDER_STATUS_LABEL.cancelled };
  if (order.status === "pending") {
    return order.payment_status === "failed"
      ? { status: "failed", label: PAYMENT_STATUS_LABEL.failed }
      : { status: "pending", label: ORDER_STATUS_LABEL.pending };
  }
  if (order.status === "on_hold") return { status: "on_hold", label: ORDER_STATUS_LABEL.on_hold };
  if (order.fulfilment_status !== "unfulfilled") {
    return { status: order.fulfilment_status, label: FULFILMENT_STATUS_LABEL[order.fulfilment_status] };
  }
  return { status: "confirmed", label: "Being prepared" };
}

export function OrderRow({ order }: { order: OrderSummary }) {
  const pill = headlineStatus(order);
  return (
    <li className="acct-order">
      <Link to={`/orders/${order.number}`} className="acct-order__link" aria-label={`Order ${order.number}, ${pill.label}`}>
        <div className="acct-order__thumbs" aria-hidden="true">
          {order.preview_images.slice(0, 3).map((url, index) => (
            <img key={index} src={url} alt="" loading="lazy" decoding="async" />
          ))}
          {order.preview_images.length === 0 && <span className="acct-order__blank">cm</span>}
        </div>
        <div className="acct-order__text">
          <p className="acct-order__number">{order.number}</p>
          <p className="muted">
            {formatDate(order.created_at)} · {plural(order.item_count, "item")}
          </p>
        </div>
        <StatusPill status={pill.status} label={pill.label} />
        <p className="acct-order__total">{money(order.total)}</p>
        <Icon name="arrow" size="sm" className="acct-order__arrow" />
      </Link>
    </li>
  );
}
