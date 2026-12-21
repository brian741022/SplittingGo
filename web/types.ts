/** API 回傳的資料型別（對應設計文件的回應格式） */

export interface Member {
  member_id: number;
  display_name: string;
  picture_url: string | null;
}

export interface LoginResult {
  access_token: string;
  expires_in: number;
  member: Member;
}

export interface Currency {
  code: string;
  name: string;
  decimals: number;
}

export interface ListPage<T> {
  data: T[];
  next_cursor: string | null;
}

export type ApiErrorCode =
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
  | "INTERNAL_ERROR"
  /** 前端自己用：連不到伺服器或回應不是 JSON */
  | "NETWORK_ERROR";
