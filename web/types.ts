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

export interface EventItem {
  event_id: number;
  title: string;
  content: string | null;
  /** YYYY-MM-DD，台北時間 */
  start_day: string | null;
  end_day: string | null;
  /** HH:mm，台北時間 */
  start_time: string | null;
  end_time: string | null;
  currency: string;
  category_ids: number[];
  is_published: boolean;
  is_host: boolean;
  member_count: number;
  /** 只有主揪看得到 */
  invite_code?: string | null;
  create_time: string;
  update_time: string;
}

export interface CategoryNode {
  category_id: number;
  name: string;
  children: CategoryNode[];
}

export interface EventMember extends Member {
  is_host: boolean;
  join_time: string;
}
