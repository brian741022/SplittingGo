import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "@/web/api-client";
import { ApiRequestError } from "@/web/errors";

function json(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function setup(responses: Response[], token: string | null = "old") {
  let current = token;
  const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => {
    const next = responses.shift();
    if (!next) throw new Error("沒有預期的請求");
    return next;
  });
  const refreshToken = vi.fn(async () => {
    current = "new";
    return "new";
  });
  const api = createApiClient({
    baseUrl: "/api/v1",
    getToken: () => current,
    refreshToken,
    fetch: fetchMock as unknown as typeof fetch,
  });
  const headerOf = (call: number) => (fetchMock.mock.calls[call]?.[1]?.headers ?? {}) as Record<string, string>;
  return { api, fetchMock, refreshToken, headerOf };
}

describe("web api client", () => {
  it("帶 Bearer token 並回傳 data", async () => {
    const { api, fetchMock, headerOf } = setup([json(200, { data: { member_id: 1 } })]);
    await expect(api.request("GET", "/me")).resolves.toEqual({ member_id: 1 });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/me");
    expect(headerOf(0).Authorization).toBe("Bearer old");
  });

  it("送出 JSON 本文與查詢字串，略過空值", async () => {
    const { api, fetchMock, headerOf } = setup([json(201, { data: { event_id: 3 } })]);
    await api.request("POST", "/events", { body: { title: "烤肉" }, query: { a: 1, b: undefined, c: null } });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/events?a=1");
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe('{"title":"烤肉"}');
    expect(headerOf(0)["Content-Type"]).toBe("application/json");
  });

  it("列表回傳 data 與 next_cursor", async () => {
    const { api } = setup([json(200, { data: [{ id: 1 }], next_cursor: "abc" })]);
    await expect(api.list("/events", { limit: 20 })).resolves.toEqual({ data: [{ id: 1 }], next_cursor: "abc" });
  });

  it("204 回傳 undefined", async () => {
    const { api } = setup([new Response(null, { status: 204 })]);
    await expect(api.request("DELETE", "/bills/1")).resolves.toBeUndefined();
  });

  it("401 時重新登入一次並用新 token 重送", async () => {
    const { api, refreshToken, headerOf } = setup([
      json(401, { error: { code: "UNAUTHENTICATED", message: "x" } }),
      json(200, { data: { ok: true } }),
    ]);
    await expect(api.request("GET", "/me")).resolves.toEqual({ ok: true });
    expect(refreshToken).toHaveBeenCalledOnce();
    expect(headerOf(1).Authorization).toBe("Bearer new");
  });

  it("沒有 token 時不帶 Authorization", async () => {
    const { api, headerOf } = setup([json(200, { data: {} })], null);
    await api.request("GET", "/me");
    expect(headerOf(0).Authorization).toBeUndefined();
  });

  it("重送後仍 401 就丟出錯誤，不會無限重試", async () => {
    const { api, refreshToken } = setup([
      json(401, { error: { code: "UNAUTHENTICATED", message: "x" } }),
      json(401, { error: { code: "UNAUTHENTICATED", message: "x" } }),
    ]);
    await expect(api.request("GET", "/me")).rejects.toMatchObject({ code: "UNAUTHENTICATED", status: 401 });
    expect(refreshToken).toHaveBeenCalledOnce();
  });

  it("錯誤轉成中文訊息並保留欄位錯誤", async () => {
    const { api } = setup([
      json(400, { error: { code: "VALIDATION_ERROR", message: "輸入資料有誤", fields: { title: "必填" } } }),
    ]);
    const error = await api.request("POST", "/events", { body: {} }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error).toMatchObject({ code: "VALIDATION_ERROR", fields: { title: "必填" } });
    expect((error as Error).message).toContain("輸入的資料有誤");
  });

  it("409 業務錯誤保留代碼", async () => {
    const { api } = setup([json(409, { error: { code: "EVENT_HAS_BILLS", message: "x" } })]);
    await expect(api.request("DELETE", "/events/1")).rejects.toMatchObject({ code: "EVENT_HAS_BILLS", status: 409 });
  });

  it("連線失敗與非 JSON 回應", async () => {
    const failing = createApiClient({
      baseUrl: "/api/v1",
      getToken: () => "t",
      refreshToken: async () => "t",
      fetch: (async () => {
        throw new TypeError("offline");
      }) as unknown as typeof fetch,
    });
    await expect(failing.request("GET", "/me")).rejects.toMatchObject({ code: "NETWORK_ERROR" });

    const { api } = setup([new Response("<html>", { status: 502 })]);
    await expect(api.request("GET", "/me")).rejects.toMatchObject({ code: "INTERNAL_ERROR", status: 502 });
  });
});
