/**
 * Remembers the order a shopper has just been sent away to pay for, so the return
 * page can always link back to it. This is a convenience only: whether the order
 * is paid is decided by the server, never by anything stored here.
 */
const KEY = "cm_last_order";

export interface LastOrder {
  number: string;
  token: string;
}

export function rememberOrder(number: string, token: string) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ number, token }));
  } catch {
    /* storage unavailable (private mode): the callback still works from the reference */
  }
}

export function lastOrder(): LastOrder | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(KEY) || "null");
    return value && typeof value.number === "string" && typeof value.token === "string" ? value : null;
  } catch {
    return null;
  }
}

/** Path of an order page; guests carry their access token in the query string. */
export function orderPath(number: string, token?: string | null): string {
  return `/orders/${encodeURIComponent(number)}${token ? `?token=${encodeURIComponent(token)}` : ""}`;
}
