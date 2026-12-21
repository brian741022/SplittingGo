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

export interface BillShare {
  member_id: number;
  /** 均分帳單為 null，結算時才計算 */
  charge: number | null;
}

export interface Bill {
  bill_id: number;
  event_id: number;
  title: string;
  payer_id: number;
  currency: string;
  total: number;
  content: string | null;
  image_path: string | null;
  /** 短效簽名網址 */
  image_url: string | null;
  split_mode: "equal" | "custom";
  shares: BillShare[];
  created_by: number;
  create_time: string;
  /** 從未修改過時為 null */
  update_time: string | null;
}

export interface ImageUpload {
  image_path: string;
  upload_url: string;
  token: string;
}

export interface Balance {
  member_id: number;
  /** 已付款總額 */
  paid: number;
  /** 應分攤總額（已取整） */
  owed: number;
  /** 正數應收、負數應付 */
  balance: number;
}

export interface Transfer {
  from_member_id: number;
  to_member_id: number;
  amount: number;
}

export interface Settlement {
  currency: string;
  total: number;
  balances: Balance[];
  transfers: Transfer[];
}
