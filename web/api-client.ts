import { ApiRequestError, isApiErrorCode } from "./errors";
import type { ListPage } from "./types";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface ApiClientOptions {
  /** API 根路徑，例如 /api/v1 */
  baseUrl: string;
  /** 目前的 access token；沒有時回 null */
  getToken: () => string | null;
  /** 收到 401 時重新登入，成功回傳新 token；無法登入時丟出錯誤 */
  refreshToken: () => Promise<string>;
  fetch?: typeof fetch;
}

type Query = Record<string, string | number | boolean | null | undefined>;

export interface RequestOptions {
  query?: Query;
  body?: unknown;
}

export interface ApiClient {
  /** 單筆資料：回傳 data；204 回傳 undefined */
  request<T>(method: HttpMethod, path: string, options?: RequestOptions): Promise<T>;
  /** 列表：回傳 data 與 next_cursor */
  list<T>(path: string, query?: Query): Promise<ListPage<T>>;
}

function buildUrl(baseUrl: string, path: string, query?: Query): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null) params.set(key, String(value));
  }
  const search = params.toString();
  return `${baseUrl}${path}${search ? `?${search}` : ""}`;
}

async function readJson(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  try {
    return await response.json();
  } catch {
    throw new ApiRequestError(response.status, response.ok ? "NETWORK_ERROR" : "INTERNAL_ERROR", "回應不是 JSON");
  }
}

function toError(status: number, body: unknown): ApiRequestError {
  const error = (body as { error?: { code?: unknown; message?: unknown; fields?: unknown } } | undefined)?.error;
  const code = isApiErrorCode(error?.code) ? error.code : status === 401 ? "UNAUTHENTICATED" : "INTERNAL_ERROR";
  const message = typeof error?.message === "string" ? error.message : "";
  const fields =
    error?.fields && typeof error.fields === "object" ? (error.fields as Record<string, string>) : undefined;
  return new ApiRequestError(status, code, message, fields);
}

export function createApiClient(options: ApiClientOptions): ApiClient {
  const doFetch = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  async function send(method: HttpMethod, url: string, body: unknown, token: string | null): Promise<Response> {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    try {
      return await doFetch(url, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: "no-store",
      });
    } catch {
      throw new ApiRequestError(0, "NETWORK_ERROR", "fetch 失敗");
    }
  }

  async function raw(method: HttpMethod, path: string, opts: RequestOptions = {}): Promise<unknown> {
    const url = buildUrl(options.baseUrl, path, opts.query);
    let response = await send(method, url, opts.body, options.getToken());
    // token 過期或不存在：重新登入一次再重送
    if (response.status === 401) {
      const token = await options.refreshToken();
      response = await send(method, url, opts.body, token);
    }
    const json = await readJson(response);
    if (!response.ok) throw toError(response.status, json);
    return json;
  }

  return {
    async request<T>(method: HttpMethod, path: string, opts?: RequestOptions) {
      const json = (await raw(method, path, opts)) as { data?: T } | undefined;
      return json?.data as T;
    },
    async list<T>(path: string, query?: Query) {
      const json = (await raw("GET", path, { query })) as { data?: T[]; next_cursor?: string | null };
      return { data: json.data ?? [], next_cursor: json.next_cursor ?? null };
    },
  };
}
