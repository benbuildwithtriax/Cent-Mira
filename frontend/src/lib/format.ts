const whole = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Format integer kobo as naira: 5400000 -> "₦54,000". */
export function money(kobo: number | null | undefined): string {
  const value = (kobo ?? 0) / 100;
  return "₦" + (Number.isInteger(value) ? whole.format(value) : cents.format(value));
}

export function toKobo(naira: string | number): number {
  const value = typeof naira === "number" ? naira : parseFloat(naira.replace(/[^0-9.]/g, ""));
  return Number.isFinite(value) ? Math.round(value * 100) : 0;
}

export function fromKobo(kobo: number | null | undefined): string {
  if (kobo === null || kobo === undefined) return "";
  const value = kobo / 100;
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

export function discountPercent(price: number, compareAt: number | null): number {
  if (!compareAt || compareAt <= price) return 0;
  return Math.round(((compareAt - price) / compareAt) * 100);
}

const dateFormat = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric" });
const dateTimeFormat = new Intl.DateTimeFormat("en-NG", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

export function formatDate(iso: string | null | undefined): string {
  return iso ? dateFormat.format(new Date(iso)) : "—";
}

export function formatDateTime(iso: string | null | undefined): string {
  return iso ? dateTimeFormat.format(new Date(iso)) : "—";
}

export function titleCase(value: string): string {
  return value.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

export function plural(count: number, one: string, many = one + "s"): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Labels shown to customers and admins for each state of an order. */
export const ORDER_STATUS_LABEL: Record<string, string> = {
  pending: "Awaiting payment",
  confirmed: "Confirmed",
  on_hold: "On hold",
  completed: "Completed",
  cancelled: "Cancelled",
};
export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  pending: "Unpaid",
  paid: "Paid",
  failed: "Payment failed",
  refund_pending: "Refund due",
  refunded: "Refunded",
};
export const FULFILMENT_STATUS_LABEL: Record<string, string> = {
  unfulfilled: "Unfulfilled",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
};
