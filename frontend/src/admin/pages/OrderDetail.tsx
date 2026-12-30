import { useEffect, useState } from "react";
import { Link, useParams as useRouteParams } from "react-router-dom";
import { Button, ErrorState, Field, Loading, Modal, StatusPill, TextField } from "../../components/ui";
import { api } from "../../lib/api";
import { FULFILMENT_STATUS_LABEL, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL, formatDateTime, fromKobo, money, plural, titleCase, toKobo } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import type { FulfilmentStatus, OrderStatus } from "../../lib/types";
import type { AdminOrder } from "../types";
import { Card, MoneyField, PageHead, Pill, Thumb, Toggle, useAction, useConfirm } from "../ui";

const FULFILMENT_ORDER: FulfilmentStatus[] = ["unfulfilled", "packed", "shipped", "delivered"];
const FULFIL_ACTION: Record<string, string> = { packed: "Mark as packed", shipped: "Mark as shipped", delivered: "Mark as delivered" };
const STOCK_LABEL: Record<string, string> = {
  reserved: "Reserved for this order",
  committed: "Deducted from stock",
  released: "Reservation released",
  restored: "Returned to stock",
};

type Dialog = null | "ship" | "cancel" | "refund" | "hold";

export default function OrderDetail() {
  const { number } = useRouteParams();
  const resource = useApi<AdminOrder>(`/admin/orders/${number}`);
  const order = resource.data;
  const { run, busy } = useAction();
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [note, setNote] = useState("");
  const [ship, setShip] = useState({ carrier: "", tracking: "" });
  const [reason, setReason] = useState("");
  const [refund, setRefund] = useState({ amount: "", restock: false, note: "" });
  useTitle(`Order ${number} · Back office`);

  const savedNote = order?.admin_note;
  useEffect(() => setNote(savedNote || ""), [savedNote]);

  if (resource.error && !order) return <ErrorState message={resource.error.message} onRetry={resource.reload} />;
  if (!order) return <Loading label="Loading order" />;

  const base = `/admin/orders/${order.number}`;
  const apply = (result: { data: AdminOrder } | undefined) => {
    if (!result) return false;
    // The action endpoints return the order without the customer summary; keep the one we have.
    resource.setData({ ...result.data, customer: order.customer });
    setDialog(null);
    return true;
  };

  const fulfilIndex = FULFILMENT_ORDER.indexOf(order.fulfilment_status);
  const nextSteps = order.status === "confirmed" ? FULFILMENT_ORDER.slice(fulfilIndex + 1) : [];
  const canCancel = ["pending", "confirmed", "on_hold"].includes(order.status);
  const canMarkPaid = order.payment_method === "pay_on_delivery" && ["pending", "failed"].includes(order.payment_status) && order.status !== "cancelled";
  const canRefund = ["paid", "refund_pending"].includes(order.payment_status);

  async function fulfil(status: FulfilmentStatus) {
    if (status === "shipped") {
      setShip({ carrier: order!.carrier || "", tracking: order!.tracking_number || "" });
      setDialog("ship");
      return;
    }
    if (status === "delivered") {
      const ok = await confirm({ title: "Mark as delivered?", body: "The customer is told their order has arrived. Fulfilment cannot be moved backwards.", confirmLabel: "Mark as delivered", danger: false });
      if (!ok) return;
    }
    apply(await run("fulfil", () => api.post<AdminOrder>(`${base}/fulfilment`, { status })));
  }

  async function setStatus(status: OrderStatus, why?: string) {
    apply(await run("status", () => api.post<AdminOrder>(`${base}/status`, { status, ...(why ? { reason: why } : {}) })));
  }

  async function markPaid() {
    const ok = await confirm({
      title: "Record payment received?",
      body: `Confirms that ${money(order!.total)} was collected in cash or by transfer for this pay-on-delivery order. Stock is deducted and the order is confirmed.`,
      confirmLabel: "Record payment",
      danger: false,
    });
    if (ok) apply(await run("paid", () => api.post<AdminOrder>(`${base}/mark-paid`)));
  }

  return (
    <>
      <PageHead title={`Order ${order.number}`} back={{ to: "/admin/orders", label: "Orders" }}>
        <span className="adm-pills">
          <StatusPill status={order.status} label={ORDER_STATUS_LABEL[order.status]} />
          <StatusPill status={order.payment_status} label={PAYMENT_STATUS_LABEL[order.payment_status]} />
          <StatusPill status={order.fulfilment_status} label={FULFILMENT_STATUS_LABEL[order.fulfilment_status]} />
        </span>
        <span className="adm-head__meta">
          Placed {formatDateTime(order.created_at)} · {order.payment_method === "pay_on_delivery" ? "Pay on delivery" : "Online payment"}
        </span>
      </PageHead>

      <div className="adm-edit">
        <div className="adm-edit__main">
          <Card title={plural(order.item_count, "item")} flush>
            <ul className="adm-lines">
              {order.items.map((item) => (
                <li key={item.id}>
                  <Thumb src={item.image_url} />
                  <div>
                    {item.product_id ? (
                      <Link to={`/admin/products/${item.product_id}`} className="adm-strong">
                        {item.product_name}
                      </Link>
                    ) : (
                      <span className="adm-strong">{item.product_name}</span>
                    )}
                    <small>
                      {[item.color, item.size, item.sku].filter(Boolean).join(" · ")}
                    </small>
                  </div>
                  <span className="adm-lines__qty">
                    {item.quantity} × {money(item.unit_price)}
                  </span>
                  <strong>{money(item.line_total)}</strong>
                </li>
              ))}
            </ul>
            <dl className="adm-totals">
              <div>
                <dt>Subtotal</dt>
                <dd>{money(order.subtotal)}</dd>
              </div>
              {order.discount_total > 0 && (
                <div>
                  <dt>Discount{order.coupon_code ? ` (${order.coupon_code})` : ""}</dt>
                  <dd>−{money(order.discount_total)}</dd>
                </div>
              )}
              <div>
                <dt>Delivery · {order.shipping_method.name}</dt>
                <dd>{order.shipping_total ? money(order.shipping_total) : "Free"}</dd>
              </div>
              <div className="adm-totals__grand">
                <dt>Total</dt>
                <dd>{money(order.total)}</dd>
              </div>
              {order.refund_amount > 0 && (
                <div>
                  <dt>Refunded {formatDateTime(order.refunded_at)}</dt>
                  <dd>−{money(order.refund_amount)}</dd>
                </div>
              )}
            </dl>
          </Card>

          <Card title="Fulfilment">
            <ol className="adm-steps">
              {FULFILMENT_ORDER.map((step, index) => (
                <li key={step} className={index <= fulfilIndex ? "is-done" : undefined} aria-current={index === fulfilIndex ? "step" : undefined}>
                  <span>{FULFILMENT_STATUS_LABEL[step]}</span>
                  {step === "shipped" && order.shipped_at && <small>{formatDateTime(order.shipped_at)}</small>}
                  {step === "delivered" && order.delivered_at && <small>{formatDateTime(order.delivered_at)}</small>}
                </li>
              ))}
            </ol>
            {(order.carrier || order.tracking_number) && (
              <p className="adm-muted">
                {order.carrier || "Carrier not recorded"} · Tracking {order.tracking_number || "not recorded"}
              </p>
            )}
            {nextSteps.length > 0 ? (
              <div className="adm-actions">
                {nextSteps.map((step, index) => (
                  <Button key={step} size="sm" variant={index === 0 ? "primary" : "ghost"} loading={busy === "fulfil" && index === 0} disabled={busy !== null} onClick={() => void fulfil(step)}>
                    {FULFIL_ACTION[step]}
                  </Button>
                ))}
              </div>
            ) : (
              <p className="adm-muted">
                {order.status === "pending" && "Fulfilment starts once payment is confirmed."}
                {order.status === "on_hold" && "Release the hold to continue fulfilling this order."}
                {order.status === "cancelled" && "This order was cancelled."}
                {order.status === "completed" && "Delivered and completed."}
                {order.status === "confirmed" && order.fulfilment_status === "delivered" && "Delivered. Complete the order to close it."}
              </p>
            )}
          </Card>

          <Card title="Payments">
            <p className="adm-muted">Stock: {STOCK_LABEL[order.stock_state] || order.stock_state}.</p>
            {order.payments.length === 0 ? (
              <p className="adm-muted">{order.payment_method === "pay_on_delivery" ? "No online payment — to be collected on delivery." : "No payment attempts yet."}</p>
            ) : (
              <ul className="adm-payments">
                {order.payments.map((payment) => (
                  <li key={payment.reference}>
                    <div>
                      <code>{payment.reference}</code>
                      <small>
                        {titleCase(payment.provider)}
                        {payment.channel ? ` · ${payment.channel}` : ""} · {formatDateTime(payment.created_at)}
                        {payment.gateway_response ? ` · ${payment.gateway_response}` : ""}
                      </small>
                    </div>
                    <Pill tone={payment.status === "success" ? "good" : payment.status === "failed" ? "bad" : "warn"}>{payment.status}</Pill>
                    <strong>{money(payment.amount)}</strong>
                  </li>
                ))}
              </ul>
            )}
            {(canMarkPaid || canRefund) && (
              <div className="adm-actions">
                {canMarkPaid && (
                  <Button size="sm" loading={busy === "paid"} onClick={() => void markPaid()}>
                    Record payment received
                  </Button>
                )}
                {canRefund && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setRefund({ amount: fromKobo(order.total), restock: false, note: "" });
                      setDialog("refund");
                    }}
                  >
                    Record a refund
                  </Button>
                )}
              </div>
            )}
          </Card>

          <Card title="Timeline">
            <ol className="adm-timeline">
              {[...order.events].reverse().map((event, index) => (
                <li key={index}>
                  <p>
                    {event.message} {event.is_public === false && <Pill>Internal</Pill>}
                  </p>
                  <small>
                    {formatDateTime(event.created_at)} · {event.actor || "system"}
                  </small>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <aside className="adm-edit__side">
          <Card title="Order status">
            <div className="adm-actions adm-actions--stack">
              {order.status === "confirmed" && order.fulfilment_status === "delivered" && (
                <Button size="sm" loading={busy === "status"} onClick={() => void setStatus("completed")}>
                  Complete order
                </Button>
              )}
              {order.status === "confirmed" && (
                <Button size="sm" variant="ghost" onClick={() => { setReason(""); setDialog("hold"); }}>
                  Put on hold
                </Button>
              )}
              {order.status === "on_hold" && (
                <Button size="sm" loading={busy === "status"} onClick={() => void setStatus("confirmed")}>
                  Release hold
                </Button>
              )}
              {canCancel && (
                <Button size="sm" variant="danger" onClick={() => { setReason(""); setDialog("cancel"); }}>
                  Cancel order
                </Button>
              )}
              {!canCancel && <p className="adm-muted">{order.status === "completed" ? "This order is complete." : `Cancelled ${formatDateTime(order.cancelled_at)}${order.cancel_reason ? ` — ${order.cancel_reason}` : ""}`}</p>}
              {order.status === "pending" && <p className="adm-muted">Awaiting payment{order.reserved_until ? `; stock is held until ${formatDateTime(order.reserved_until)}` : ""}. Orders are confirmed only by a verified payment.</p>}
            </div>
          </Card>

          <Card title="Customer">
            <dl className="adm-dl">
              <div>
                <dt>Name</dt>
                <dd>{order.customer ? <Link to={`/admin/customers/${order.customer.id}`} className="link">{order.customer_name}</Link> : `${order.customer_name} (guest)`}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd><a href={`mailto:${order.email}`} className="link">{order.email}</a></dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd><a href={`tel:${order.phone}`} className="link">{order.phone}</a></dd>
              </div>
              {order.customer && (
                <div>
                  <dt>Orders</dt>
                  <dd>{plural(order.customer.order_count, "order")} with this account</dd>
                </div>
              )}
            </dl>
          </Card>

          <Card title="Deliver to">
            <address className="adm-address">
              {order.shipping_address.full_name}
              <br />
              {order.shipping_address.line1}
              {order.shipping_address.line2 && (
                <>
                  <br />
                  {order.shipping_address.line2}
                </>
              )}
              <br />
              {order.shipping_address.city}, {order.shipping_address.state}
              <br />
              {order.shipping_address.country}
              <br />
              {order.shipping_address.phone}
            </address>
            <p className="adm-muted">
              {order.shipping_method.name}
              {order.shipping_method.eta ? ` · ${order.shipping_method.eta}` : ""}
            </p>
            {order.customer_note && <p className="alert">“{order.customer_note}”</p>}
          </Card>

          <Card title="Internal note">
            <TextField label="Visible to staff only" rows={4} value={note} maxLength={1000} onChange={(event) => setNote(event.target.value)} />
            <div className="adm-actions">
              <Button size="sm" variant="ghost" loading={busy === "note"} disabled={!note.trim() || note.trim() === (order.admin_note || "")} onClick={async () => void apply(await run("note", () => api.post<AdminOrder>(`${base}/note`, { note: note.trim() })))}>
                Save note
              </Button>
            </div>
          </Card>
        </aside>
      </div>

      <Modal
        open={dialog === "ship"}
        onClose={() => setDialog(null)}
        title="Mark as shipped"
        width={480}
        footer={
          <div className="adm-modal-actions">
            <Button variant="ghost" onClick={() => setDialog(null)}>Cancel</Button>
            <Button loading={busy === "fulfil"} onClick={async () => void apply(await run("fulfil", () => api.post<AdminOrder>(`${base}/fulfilment`, { status: "shipped", carrier: ship.carrier, tracking_number: ship.tracking })))}>
              Mark as shipped
            </Button>
          </div>
        }
      >
        <p className="adm-muted">The customer is emailed that their order is on its way, with these details on their tracking page.</p>
        <Field label="Carrier" optional value={ship.carrier} maxLength={80} onChange={(event) => setShip({ ...ship, carrier: event.target.value })} data-autofocus />
        <Field label="Tracking number" optional value={ship.tracking} maxLength={80} onChange={(event) => setShip({ ...ship, tracking: event.target.value })} />
      </Modal>

      <Modal
        open={dialog === "cancel" || dialog === "hold"}
        onClose={() => setDialog(null)}
        title={dialog === "hold" ? "Put order on hold" : "Cancel this order?"}
        width={480}
        footer={
          <div className="adm-modal-actions">
            <Button variant="ghost" onClick={() => setDialog(null)}>Keep as is</Button>
            <Button variant={dialog === "hold" ? "primary" : "danger"} loading={busy === "status"} onClick={() => void setStatus(dialog === "hold" ? "on_hold" : "cancelled", reason.trim())}>
              {dialog === "hold" ? "Put on hold" : "Cancel order"}
            </Button>
          </div>
        }
      >
        <p className="adm-muted">
          {dialog === "hold"
            ? "Fulfilment pauses until the hold is released. The customer is not notified."
            : order.payment_status === "paid"
              ? "Stock goes back on sale and the order is flagged for refund — record the refund once the money has been returned."
              : "Reserved stock goes back on sale and the customer is notified. This cannot be undone."}
        </p>
        <Field label="Reason" optional value={reason} maxLength={200} onChange={(event) => setReason(event.target.value)} data-autofocus />
      </Modal>

      <Modal
        open={dialog === "refund"}
        onClose={() => setDialog(null)}
        title="Record a refund"
        width={480}
        footer={
          <div className="adm-modal-actions">
            <Button variant="ghost" onClick={() => setDialog(null)}>Cancel</Button>
            <Button
              variant="danger"
              loading={busy === "refund"}
              onClick={async () => void apply(await run("refund", () => api.post<AdminOrder>(`${base}/refund`, { amount: toKobo(refund.amount), restock: refund.restock, ...(refund.note.trim() ? { note: refund.note.trim() } : {}) })))}
            >
              Record refund
            </Button>
          </div>
        }
      >
        <p className="alert alert--warning">This records a refund you have already issued from the payment provider's dashboard or by bank transfer. It does not move money.</p>
        <MoneyField label="Amount refunded" value={refund.amount} onChange={(value) => setRefund({ ...refund, amount: value })} hint={`Order total ${money(order.total)}`} />
        {order.stock_state === "committed" && <Toggle label="Return the items to stock" hint="Use when the goods have come back in sellable condition." checked={refund.restock} onChange={(value) => setRefund({ ...refund, restock: value })} />}
        <Field label="Note" optional value={refund.note} maxLength={200} onChange={(event) => setRefund({ ...refund, note: event.target.value })} />
      </Modal>
      {confirmDialog}
    </>
  );
}
