import { ZodError } from "zod";

/** 設計文件「回應格式」定義的錯誤代碼 */
export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "EVENT_NOT_PUBLISHED"
  | "EVENT_ALREADY_PUBLISHED"
  | "EVENT_HAS_BILLS"
  | "MEMBER_HAS_BILLS"
  | "LAST_HOST"
  | "SHARES_MISMATCH"
  | "NOT_EVENT_MEMBER"
  | "INTERNAL_ERROR";

const STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  EVENT_NOT_PUBLISHED: 409,
  EVENT_ALREADY_PUBLISHED: 409,
  EVENT_HAS_BILLS: 409,
  MEMBER_HAS_BILLS: 409,
  LAST_HOST: 409,
  SHARES_MISMATCH: 422,
  NOT_EVENT_MEMBER: 422,
  INTERNAL_ERROR: 500,
};

const DEFAULT_MESSAGE: Record<ErrorCode, string> = {
  VALIDATION_ERROR: "輸入資料有誤",
  UNAUTHENTICATED: "請重新登入",
  FORBIDDEN: "沒有權限",
  NOT_FOUND: "資料不存在",
  EVENT_NOT_PUBLISHED: "活動尚未發布",
  EVENT_ALREADY_PUBLISHED: "活動已發布，不能改回未發布",
  EVENT_HAS_BILLS: "活動仍有帳單",
  MEMBER_HAS_BILLS: "成員仍有帳單紀錄，不能移除",
  LAST_HOST: "活動至少要保留一位主揪",
  SHARES_MISMATCH: "分攤合計不等於帳單總額",
  NOT_EVENT_MEMBER: "付款人或分攤者不是活動成員",
  INTERNAL_ERROR: "伺服器錯誤",
};

export type FieldErrors = Record<string, string>;

export class ApiError extends Error {
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    message?: string,
    readonly fields?: FieldErrors,
  ) {
    super(message ?? DEFAULT_MESSAGE[code]);
    this.name = "ApiError";
    this.status = STATUS[code];
  }
}

export function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === "string" && Object.hasOwn(STATUS, value);
}

// ---------------------------------------------------------------------------
// 成功回應
// ---------------------------------------------------------------------------

export function ok<T>(data: T, status = 200): Response {
  return Response.json({ data }, { status });
}

export function created<T>(data: T): Response {
  return ok(data, 201);
}

export function list<T>(data: T[], nextCursor: string | null): Response {
  return Response.json({ data, next_cursor: nextCursor });
}

export function noContent(): Response {
  return new Response(null, { status: 204 });
}

// ---------------------------------------------------------------------------
// 錯誤回應
// ---------------------------------------------------------------------------

export function errorResponse(error: ApiError): Response {
  const body: { code: ErrorCode; message: string; fields?: FieldErrors } = {
    code: error.code,
    message: error.message,
  };
  if (error.fields && Object.keys(error.fields).length > 0) {
    body.fields = error.fields;
  }
  const headers: HeadersInit = error.status === 401 ? { "WWW-Authenticate": "Bearer" } : {};
  return Response.json({ error: body }, { status: error.status, headers });
}

/** 把 zod 的錯誤轉成 { "欄位路徑": "訊息" } */
export function zodFields(error: ZodError): FieldErrors {
  const fields: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.map(String).join(".") : "_";
    fields[key] ??= issue.message;
  }
  return fields;
}

/** 任何錯誤都轉成 ApiError；未知錯誤記錄後回 500，不外洩細節 */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof ZodError) return new ApiError("VALIDATION_ERROR", undefined, zodFields(error));
  console.error("[api] unexpected error", error);
  return new ApiError("INTERNAL_ERROR");
}

type Handler<C> = (request: Request, context: C) => Promise<Response>;

/** 包住 Route Handler，統一錯誤格式 */
export function handler<C = unknown>(fn: Handler<C>): Handler<C> {
  return async (request, context) => {
    try {
      return await fn(request, context);
    } catch (error) {
      return errorResponse(toApiError(error));
    }
  };
}

/** 時間一律輸出為 UTC 的 ISO 8601，到秒，例如 2026-12-15T06:15:00Z */
export function isoUtc(value: string): string;
export function isoUtc(value: string | null): string | null;
export function isoUtc(value: string | null): string | null {
  if (value === null) return null;
  return new Date(value).toISOString().replace(/\.\d{3}Z$/, "Z");
}
