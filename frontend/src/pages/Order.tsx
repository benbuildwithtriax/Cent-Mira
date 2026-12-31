import { useEffect, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { Icon } from "../components/Icon";
import { Img } from "../components/Img";
import { rememberOrder } from "../components/shopping/lastOrder";
import { Totals } from "../components/shopping/Totals";
import { Button, ButtonLink, Crumbs, Empty, Loading, Modal, StatusPill } from "../components/ui";
import { useAuth } from "../context/auth";
import { useToast } from "../context/toast";
import { api, ApiError, query } from "../lib/api";
import { FULFILMENT_STATUS_LABEL, formatDate, formatDateTime, money, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from "../lib/format";
import { useApi, useTitle } from "../lib/hooks";
import { useSite } from "../context/site";
import type { Order as OrderData, PaymentStart } from "../lib/types";
import "../styles/shopping.css";

const STEPS = [
  { key: "placed", label: "Placed" },
  { key: "confirmed", label: "Confirmed" },
  { key: "packed", label: "Packed" },
  { key: "shipped", label: "On its way" },
  { key: "delivered", label: "Delivered" },
] as const;

/** How far along the journey an order is, as an index into STEPS. */
function progress(order: OrderData): number {
  if (order.fulfilment_status === "delivered") return 4;
  if (order.fulfilment_status === "shipped") return 3;
  if (order.fulfilment_status === "packed") return 2;
  if (order.status === "confirmed" || order.status === "completed" || order.status === "on_hold") return 1;
  return 0;
}

function minutesLeft(iso: string | null, now: number): number | null {
  if (!iso) return null;
  return Math.ceil((new Date(iso).getTime() - now) / 60000);
}

const EVENT_ICON: Record<string, string> = {
  placed: "bag",
  confirmed: "check",
  paid: "card",
  payment_failed: "alert",
  cancelled: "close",
  packed: "box",
  shipped: "truck",
  delivered: "home",
  refunded: "return",
  refund_pending: "return",
  on_hold: "clock",
};

export default function Order() {
  const { number = "" } = useParams();
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const location = useLocation();
  const flash = (location.state || {}) as { justPlaced?: boolean; justPaid?: boolean; notice?: string };
  const { user } = useAuth();
  const toast = useToast();
  const path = `/orders/${encodeURIComponent(number)}${query({ token })}`;
  const { data: order, loading, error, setData, reload } = useApi<OrderData>(path);
  const [paying, setPaying] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useTitle(order ? `Order ${order.number}` : "Your order");
  const { site } = useSite();

  // Tick the reservation countdown while an order is waiting for payment.
  const waiting = Boolean(order?.can_pay && order.reserved_until);
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => setNow(Date.now()), 20000);
    return () => window.clearInterval(timer);
  }, [waiting]);

  const left = order && waiting ? minutesLeft(order.reserved_until, now) : null;
  // When the hold lapses the server cancels the order; reload once to show that.
  useEffect(() => {
    if (left !== null && left <= 0) reload();
  }, [left, reload]);

  if (loading && !order) {
    return (
      <div className="wrap section">
        <Loading label="Loading your order" />
      </div>
    );
  }
  if (error || !order) {
    return (
      <div className="wrap section">
        <Empty
          title="We could not find that order"
          action={
            <div className="cluster" style={{ justifyContent: "center" }}>
              <ButtonLink to="/track-order">Track an order</ButtonLink>
              {!user && (
                <ButtonLink to={`/login?next=${encodeURIComponent(location.pathname)}`} variant="ghost">
                  Sign in
                </ButtonLink>
              )}
            </div>
          }
        >
          {error && error.status !== 404
            ? error.message
            : "Check the link from your confirmation email, or look it up with your order number and email address."}
        </Empty>
      </div>
    );
  }

  async function pay() {
    if (!order) return;
    setPaying(true);
    setProblem(null);
    try {
      const result = await api.post<PaymentStart>(`/orders/${encodeURIComponent(order.number)}/pay${query({ token })}`, { token });
      rememberOrder(order.number, token);
      if (result.data.authorization_url) {
        window.location.assign(result.data.authorization_url);
        return;
      }
      setPaying(false);
      setProblem("The payment page could not be opened. Please try again.");
    } catch (err) {
      setPaying(false);
      setProblem(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      reload();
    }
  }

  async function cancel() {
    if (!order) return;
    setCancelling(true);
    setProblem(null);
    try {
      const result = await api.post<OrderData>(`/orders/${encodeURIComponent(order.number)}/cancel${query({ token })}`, { token });
      setData(result.data);
      toast.success(result.message || "Your order has been cancelled.");
    } catch (err) {
      setProblem(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      reload();
    } finally {
      setCancelling(false);
      setCancelOpen(false);
    }
  }

  const cancelled = order.status === "cancelled";
  const step = progress(order);
  const address = order.shipping_address;
  const events = [...order.events].reverse();
  const canCancel = order.can_cancel && order.fulfilment_status === "unfulfilled";

  let headline = "Thank you";
  if (cancelled) headline = "Order cancelled";
  else if (order.can_pay) headline = order.payment_status === "failed" ? "Payment needed" : "Almost there";
  else if (order.fulfilment_status === "delivered") headline = "Delivered";
  else if (order.fulfilment_status === "shipped") headline = "On its way";

  return (
    <div className="wrap order">
      <header className="page-head">
        <Crumbs
          items={
            user
              ? [{ label: "Account", to: "/account" }, { label: "Orders", to: "/account/orders" }, { label: order.number }]
              : [{ label: "Home", to: "/" }, { label: "Track an order", to: "/track-order" }, { label: order.number }]
          }
        />
        <div className="page-head__row">
          <div>
            <p className="eyebrow">Order {order.number}</p>
            <h1 className="display display--l">
              {headline}
              {!cancelled && !order.can_pay && step < 3 && <em className="clay">, {order.customer_name.split(" ")[0]}.</em>}
            </h1>
          </div>
          <div className="order__pills">
            <StatusPill status={order.status} label={ORDER_STATUS_LABEL[order.status]} />
            <StatusPill status={order.payment_status} label={order.payment_method === "pay_on_delivery" && order.payment_status === "pending" ? "Pay on delivery" : PAYMENT_STATUS_LABEL[order.payment_status]} />
            {!cancelled && <StatusPill status={order.fulfilment_status} label={FULFILMENT_STATUS_LABEL[order.fulfilment_status]} />}
          </div>
        </div>
        <p className="muted order__placed">
          Placed {formatDateTime(order.created_at)} · Confirmation sent to {order.email}
        </p>
      </header>

      <div className="order__notices" aria-live="polite">
        {flash.notice && (
          <p className="alert alert--warning" role="alert">
            {flash.notice}
          </p>
        )}
        {problem && (
          <p className="alert alert--error" role="alert">
            {problem}
          </p>
        )}
        {flash.justPaid && order.payment_status === "paid" && (
          <p className="alert alert--success" role="status">
            Payment received. Your order is confirmed{site.email_enabled ? ", and we will email you when it ships" : ", and every update will show on this page"}.
          </p>
        )}
        {flash.justPlaced && order.payment_method === "pay_on_delivery" && !cancelled && (
          <p className="alert alert--success" role="status">
            Your order is confirmed. You will pay {money(order.total)} when it arrives.
          </p>
        )}
        {order.can_pay && (
          <div className={`order-pay ${order.payment_status === "failed" ? "order-pay--failed" : ""}`}>
            <div>
              <h2 className="order-pay__title">
                {order.payment_status === "failed" ? "Your last payment attempt failed" : "This order has not been paid for yet"}
              </h2>
              <p>
                {left !== null && left > 0 ? (
                  <>
                    Your items are held for another <strong>{left} {left === 1 ? "minute" : "minutes"}</strong> (until{" "}
                    {new Date(order.reserved_until as string).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}). After
                    that the order is cancelled and the stock released.
                  </>
                ) : (
                  <>Complete the payment to confirm your order.</>
                )}
              </p>
            </div>
            <Button variant="clay" size="lg" loading={paying} onClick={() => void pay()}>
              Pay {money(order.total)}
            </Button>
          </div>
        )}
        {cancelled && (
          <p className="alert alert--error">
            {order.cancel_reason || "This order was cancelled."}
            {order.payment_status === "refund_pending" && " Your refund is being processed."}
            {order.payment_status === "refunded" && ` ${money(order.refund_amount)} has been refunded.`}
          </p>
        )}
        {!cancelled && order.payment_status === "refund_pending" && (
          <p className="alert alert--warning">A refund is being processed for this order.</p>
        )}
        {!user && token && (
          <p className="order__guest muted">
            <Icon name="lock" size="sm" /> This private link is the key to your order, so keep it safe. You can also find the order
            again with its number and your email on the <Link to="/track-order" className="link">tracking page</Link>.
          </p>
        )}
      </div>

      {!cancelled && (
        <ol className="order-steps" aria-label="Order progress">
          {STEPS.map((item, index) => (
            <li
              key={item.key}
              className={`order-steps__item ${index <= step ? "is-done" : ""} ${index === step ? "is-current" : ""}`}
              aria-current={index === step ? "step" : undefined}
            >
              <span className="order-steps__dot" aria-hidden="true">
                {index <= step && <Icon name="check" size="sm" />}
              </span>
              <span className="order-steps__label">{item.label}</span>
              <span className="sr-only">{index < step ? " — done" : index === step ? " — current" : " — to come"}</span>
            </li>
          ))}
        </ol>
      )}

      <div className="order__grid">
        <div className="order__main">
          <section className="panel" aria-labelledby="order-items">
            <h2 className="panel__title" id="order-items">
              Items
            </h2>
            <ul className="order-items">
              {order.items.map((item) => (
                <li key={item.id} className="order-item">
                  <Img src={item.image_url || undefined} alt="" ratio="4 / 5" sizes="80px" className="order-item__media" />
                  <div className="order-item__text">
                    {item.product_slug ? (
                      <Link to={`/products/${item.product_slug}`} className="order-item__name">
                        {item.product_name}
                      </Link>
                    ) : (
                      <span className="order-item__name">{item.product_name}</span>
                    )}
                    <p className="muted">
                      {[item.color, item.size && `Size ${item.size}`].filter(Boolean).join(" · ")}
                    </p>
                    <p className="muted">
                      {item.quantity} × {money(item.unit_price)}
                    </p>
                  </div>
                  <p className="order-item__total">{money(item.line_total)}</p>
                </li>
              ))}
            </ul>
            <div className="order__totals">
              <Totals
                subtotal={order.subtotal}
                discount={order.discount_total}
                couponCode={order.coupon_code}
                shipping={order.shipping_total}
                total={order.total}
              />
            </div>
          </section>

          <section className="panel" aria-labelledby="order-history">
            <h2 className="panel__title" id="order-history">
              Updates
            </h2>
            <ol className="order-events">
              {events.map((event, index) => (
                <li key={`${event.created_at}-${index}`} className={`order-event order-event--${event.type}`}>
                  <span className="order-event__icon" aria-hidden="true">
                    <Icon name={(EVENT_ICON[event.type] || "clock") as never} size="sm" />
                  </span>
                  <div>
                    <p>{event.message}</p>
                    <time className="muted" dateTime={event.created_at}>
                      {formatDateTime(event.created_at)}
                    </time>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="order__side">
          <section className="panel" aria-labelledby="order-delivery">
            <h2 className="panel__title" id="order-delivery">
              Delivery
            </h2>
            <address className="order__address">
              <strong>{address.full_name}</strong>
              <br />
              {address.line1}
              {address.line2 && (
                <>
                  <br />
                  {address.line2}
                </>
              )}
              <br />
              {address.city}, {address.state}
              <br />
              {address.phone}
            </address>
            <dl className="order__facts">
              <dt>Method</dt>
              <dd>
                {order.shipping_method.name}
                {order.shipping_method.eta && <span className="muted"> · {order.shipping_method.eta}</span>}
              </dd>
              {order.tracking_number && (
                <>
                  <dt>Tracking</dt>
                  <dd>
                    {order.carrier ? `${order.carrier} · ` : ""}
                    {order.tracking_number}
                  </dd>
                </>
              )}
              {order.shipped_at && (
                <>
                  <dt>Shipped</dt>
                  <dd>{formatDate(order.shipped_at)}</dd>
                </>
              )}
              {order.delivered_at && (
                <>
                  <dt>Delivered</dt>
                  <dd>{formatDate(order.delivered_at)}</dd>
                </>
              )}
              {order.customer_note && (
                <>
                  <dt>Your note</dt>
                  <dd>{order.customer_note}</dd>
                </>
              )}
            </dl>
          </section>

          <section className="panel" aria-labelledby="order-payment">
            <h2 className="panel__title" id="order-payment">
              Payment
            </h2>
            <dl className="order__facts">
              <dt>Method</dt>
              <dd>{order.payment_method === "online" ? "Online — card, transfer or USSD" : "Pay on delivery"}</dd>
              <dt>Status</dt>
              <dd>{PAYMENT_STATUS_LABEL[order.payment_status]}</dd>
              {order.paid_at && (
                <>
                  <dt>Paid</dt>
                  <dd>{formatDateTime(order.paid_at)}</dd>
                </>
              )}
              {order.refund_amount > 0 && (
                <>
                  <dt>Refunded</dt>
                  <dd>{money(order.refund_amount)}</dd>
                </>
              )}
            </dl>
          </section>

          <div className="order__actions">
            {canCancel && (
              <Button variant="ghost" block onClick={() => setCancelOpen(true)}>
                Cancel order
              </Button>
            )}
            <ButtonLink to="/shop" variant="ghost" block>
              Continue shopping
            </ButtonLink>
            <p className="muted">
              Questions about this order? <Link to="/help" className="link">Get help</Link>
            </p>
          </div>
        </aside>
      </div>

      <Modal
        open={cancelOpen}
        onClose={() => !cancelling && setCancelOpen(false)}
        title="Cancel this order?"
        width={460}
        footer={
          <div className="cluster" style={{ justifyContent: "flex-end" }}>
            <Button variant="ghost" onClick={() => setCancelOpen(false)} disabled={cancelling}>
              Keep order
            </Button>
            <Button variant="danger" loading={cancelling} onClick={() => void cancel()}>
              Yes, cancel it
            </Button>
          </div>
        }
      >
        <p>
          Order {order.number} will be cancelled and the items returned to stock.
          {order.payment_status === "paid" && " Because it is already paid, a refund will be arranged to your original payment method."}
        </p>
      </Modal>
    </div>
  );
}
