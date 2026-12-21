import type { ApiErrorCode } from "./types";

/** 給使用者看的錯誤說明 */
const MESSAGES: Record<ApiErrorCode, string> = {
  VALIDATION_ERROR: "輸入的資料有誤，請檢查後再試一次",
  UNAUTHENTICATED: "登入已過期，請重新開啟",
  FORBIDDEN: "你沒有權限進行這個操作",
  NOT_FOUND: "找不到資料，或你不是這個活動的成員",
  EVENT_NOT_PUBLISHED: "活動尚未發布，發布後才能加入或記帳",
  EVENT_ALREADY_PUBLISHED: "活動已發布，不能改回草稿",
  EVENT_HAS_BILLS: "活動已有帳單，不能刪除或更改幣別",
  MEMBER_HAS_BILLS: "這位成員已有建立、付款或分攤紀錄，不能移除",
  LAST_HOST: "活動至少要保留一位主揪",
  SHARES_MISMATCH: "每人分攤金額的合計要等於帳單總額",
  NOT_EVENT_MEMBER: "付款人或分攤者不是活動成員",
  INTERNAL_ERROR: "伺服器發生錯誤，請稍後再試",
  NETWORK_ERROR: "連線失敗，請確認網路後再試一次",
};

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    /** 伺服器回傳的訊息，只用於除錯 */
    readonly serverMessage: string,
    /** 欄位驗證錯誤：欄位名稱 → 說明 */
    readonly fields: Record<string, string> = {},
  ) {
    super(MESSAGES[code]);
    this.name = "ApiRequestError";
  }
}

/** 任何錯誤轉成給使用者看的一句話 */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) return error.message;
  return MESSAGES.INTERNAL_ERROR;
}

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === "string" && Object.hasOwn(MESSAGES, value);
}
