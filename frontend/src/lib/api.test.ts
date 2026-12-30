import { describe, expect, it, vi } from "vitest";
import { api, ApiError, query, setSessionLostHandler } from "./api";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("query", () => {
  it("skips empty values and joins lists", () => {
    expect(query({ q: "linen", size: ["M", "L"], in_stock: true, on_sale: false, page: 2, color: "", sort: null })).toBe(
      "?q=linen&size=M%2CL&in_stock=1&page=2",
    );
    expect(query({})).toBe("");
  });
});

describe("api client", () => {
  it("sends reads without CSRF headers", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(json(200, { data: { ok: true } }));
    const result = await api.get<{ ok: boolean }>("/site");
    expect(result.data.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/site");
    expect((init!.headers as Record<string, string>)["X-Requested-With"]).toBeUndefined();
    expect(init!.credentials).toBe("same-origin");
  });

  it("marks writes as AJAX and echoes the CSRF cookie", async () => {
    document.cookie = "csrf_access_token=abc123; path=/";
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(json(201, { data: {} }));
    await api.post("/cart/items", { variant_id: 7, quantity: 2 });
    const init = fetchMock.mock.calls[0][1]!;
    const headers = init.headers as Record<string, string>;
    expect(headers["X-Requested-With"]).toBe("XMLHttpRequest");
    expect(headers["X-CSRF-TOKEN"]).toBe("abc123");
    expect(init.body).toBe(JSON.stringify({ variant_id: 7, quantity: 2 }));
  });

  it("turns error envelopes into ApiError with field messages", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      json(422, { error: { code: "validation_error", message: "Check the form.", fields: { email: "Enter a valid email address." } } }),
    );
    const error = await api.post("/newsletter", { email: "nope" }).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(422);
    expect(error.code).toBe("validation_error");
    expect(error.fields.email).toBe("Enter a valid email address.");
  });

  it("refreshes an expired session once and retries the call", async () => {
    document.cookie = "csrf_refresh_token=refresh-csrf; path=/";
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json(401, { error: { code: "token_expired", message: "Expired" } }))
      .mockResolvedValueOnce(json(200, { data: {} })) // refresh
      .mockResolvedValueOnce(json(200, { data: { name: "Ada" } }));
    const result = await api.get<{ name: string }>("/account/overview");
    expect(result.data.name).toBe("Ada");
    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([
      "/api/v1/account/overview",
      "/api/v1/auth/refresh",
      "/api/v1/account/overview",
    ]);
  });

  it("reports a lost session when the refresh fails", async () => {
    document.cookie = "csrf_refresh_token=refresh-csrf; path=/";
    const lost = vi.fn();
    setSessionLostHandler(lost);
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json(401, { error: { code: "token_expired", message: "Expired" } }))
      .mockResolvedValueOnce(json(401, { error: { code: "session_invalid", message: "Gone" } }));
    await expect(api.get("/account/overview")).rejects.toMatchObject({ status: 401 });
    expect(lost).toHaveBeenCalledTimes(1);
    setSessionLostHandler(() => {});
  });

  it("does not treat a wrong password as a lost session", async () => {
    const lost = vi.fn();
    setSessionLostHandler(lost);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(json(401, { error: { code: "invalid_credentials", message: "Wrong" } }));
    await expect(api.post("/auth/login", {})).rejects.toMatchObject({ code: "invalid_credentials" });
    expect(lost).not.toHaveBeenCalled();
    setSessionLostHandler(() => {});
  });

  it("explains network failures in plain words", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(api.get("/site")).rejects.toMatchObject({ status: 0, code: "network_error" });
  });
});
