import { ApiError, isErrorCode, type ErrorCode } from "./http";

/** PostgREST / Postgres 回傳的錯誤 */
export interface PostgrestLikeError {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
}

/**
 * 把資料庫錯誤轉成 API 錯誤。
 * - Postgres function 以 raise exception '<CODE>' 回報（SQLSTATE P0001），訊息即錯誤代碼。
 * - 檢查約束（23514）與格式錯誤（22xxx）視為輸入錯誤。
 * - 其他錯誤一律 500，不回傳資料庫訊息。
 */
export function fromDbError(error: PostgrestLikeError, overrides: Partial<Record<string, ErrorCode>> = {}): ApiError {
  const sqlstate = error.code ?? "";
  const override = overrides[sqlstate];
  if (override) return new ApiError(override);

  if (sqlstate === "P0001" && isErrorCode(error.message)) {
    if (error.message === "VALIDATION_ERROR" && error.details) {
      return new ApiError("VALIDATION_ERROR", undefined, { [error.details]: "內容不正確" });
    }
    return new ApiError(error.message);
  }
  if (sqlstate === "23514" || sqlstate.startsWith("22")) {
    return new ApiError("VALIDATION_ERROR");
  }

  console.error("[db] unexpected error", { code: error.code, message: error.message });
  return new ApiError("INTERNAL_ERROR");
}

/** supabase-js 的查詢結果：有錯就丟出 ApiError，否則回傳 data */
export function unwrap<T>(result: { data: T; error: PostgrestLikeError | null }, overrides?: Partial<Record<string, ErrorCode>>): T {
  if (result.error) throw fromDbError(result.error, overrides);
  return result.data;
}
