/**
 * Thin fetch wrapper for the Cent Mira API.
 * - Same-origin cookies carry the session (httpOnly JWT) and the guest bag.
 * - Every write sends X-Requested-With plus the double-submit CSRF token.
 * - An expired access token is refreshed once, transparently, then the call is retried.
 */
import type { PageMeta } from "./types";

const BASE = "/api/v1";

export class ApiError extends Error {
  status: number;
  code: string;
  fields: Record<string, string>;
  payload: Record<string, unknown>;

  constructor(status: number, code: string, message: string, payload: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = (payload.fields as Record<string, string>) || {};
    this.payload = payload;
  }
}

function cookie(name: string): string | null {
  const match = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
  return match ? decodeURIComponent(match[1]) : null;
}

export interface ApiResult<T> {
  data: T;
  meta?: PageMeta;
  message?: string;
}

interface Options {
  method?: string;
  body?: unknown;
  form?: FormData;
  signal?: AbortSignal;
}

let refreshing: Promise<boolean> | null = null;
let onSessionLost: (() => void) | null = null;

/** Lets the auth context react when the server says the session is gone. */
export function setSessionLostHandler(handler: () => void) {
  onSessionLost = handler;
}

async function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = fetch(`${BASE}/auth/refresh`, {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "X-Requested-With": "XMLHttpRequest",
        "X-CSRF-TOKEN": cookie("csrf_refresh_token") || "",
        "Content-Type": "application/json",
      },
      body: "{}",
    })
      .then((response) => response.ok)
      .catch(() => false)
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

async function send(path: string, options: Options): Promise<Response> {
  const method = options.method || "GET";
  const headers: Record<string, string> = { Accept: "application/json" };
  if (method !== "GET") {
    headers["X-Requested-With"] = "XMLHttpRequest";
    const csrf = cookie("csrf_access_token");
    if (csrf) headers["X-CSRF-TOKEN"] = csrf;
  }
  let body: BodyInit | undefined;
  if (options.form) {
    body = options.form;
  } else if (method !== "GET") {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body ?? {});
  }
  return fetch(BASE + path, { method, headers, body, credentials: "same-origin", signal: options.signal });
}

export async function request<T>(path: string, options: Options = {}): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await send(path, options);
    if (response.status === 401 && cookie("csrf_refresh_token")) {
      const peek = await response.clone().json().catch(() => null);
      const code = peek?.error?.code;
      if (code === "token_expired" || code === "auth_required" || code === "csrf_failed") {
        if (await refreshSession()) {
          response = await send(path, options);
        }
      }
    }
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new ApiError(0, "network_error", "We could not reach Cent Mira. Check your connection and try again.");
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = payload?.error || {};
    if (response.status === 401 && error.code !== "invalid_credentials" && onSessionLost) onSessionLost();
    throw new ApiError(
      response.status,
      error.code || "http_error",
      error.message || "Something went wrong. Please try again.",
      error,
    );
  }
  return payload as ApiResult<T>;
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) => request<T>(path, { signal }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: "POST", body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: "PUT", body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: "PATCH", body }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
  upload: <T>(path: string, form: FormData) => request<T>(path, { method: "POST", form }),
};

/** Build a query string, skipping empty values. Arrays become comma-separated lists. */
export function query(params: Record<string, string | number | boolean | string[] | null | undefined>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === null || value === undefined || value === "" || value === false) return;
    if (Array.isArray(value)) {
      if (value.length) search.set(key, value.join(","));
    } else {
      search.set(key, value === true ? "1" : String(value));
    }
  });
  const text = search.toString();
  return text ? `?${text}` : "";
}
