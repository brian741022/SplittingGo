import "server-only";
import { z } from "zod";
import { CURRENCY_CODES } from "./currencies";
import { unwrap } from "./db-error";
import { ApiError, isoUtc } from "./http";
import { db } from "./supabase";
import { date, id, time, trimmedText } from "./validation";

// ---------------------------------------------------------------------------
// 輸入格式
// ---------------------------------------------------------------------------

const eventFields = {
  title: trimmedText(100),
  content: z.string().max(2000).nullable(),
  start_day: date.nullable(),
  end_day: date.nullable(),
  start_time: time.nullable(),
  end_time: time.nullable(),
  currency: z.enum(CURRENCY_CODES, { error: "不支援的幣別" }),
  category_ids: z.array(id).max(20),
};

/** 開始、結束的日期時間是否合理（只檢查有給的欄位） */
function checkSchedule(value: Partial<Record<"start_day" | "end_day" | "start_time" | "end_time", string | null>>, ctx: z.RefinementCtx) {
  if (value.start_time && !value.start_day) {
    ctx.addIssue({ code: "custom", path: ["start_day"], message: "有開始時間就要有開始日期" });
  }
  if (value.end_time && !value.end_day) {
    ctx.addIssue({ code: "custom", path: ["end_day"], message: "有結束時間就要有結束日期" });
  }
  if (value.start_day && value.end_day) {
    const start = `${value.start_day}T${value.start_time ?? "00:00"}`;
    const end = `${value.end_day}T${value.end_time ?? "00:00"}`;
    if (end < start) {
      ctx.addIssue({ code: "custom", path: ["end_day"], message: "結束不可早於開始" });
    }
  }
}

export const CreateEventBody = z
  .object({
    title: eventFields.title,
    content: eventFields.content.optional(),
    start_day: eventFields.start_day.optional(),
    end_day: eventFields.end_day.optional(),
    start_time: eventFields.start_time.optional(),
    end_time: eventFields.end_time.optional(),
    currency: eventFields.currency.optional(),
    category_ids: eventFields.category_ids.optional(),
  })
  .strict()
  .superRefine(checkSchedule);

/** PATCH：只更新有傳的欄位。is_published 只能設為 true（發布）；傳 false 由資料庫判斷是否允許 */
export const UpdateEventBody = z
  .object({
    title: eventFields.title.optional(),
    content: eventFields.content.optional(),
    start_day: eventFields.start_day.optional(),
    end_day: eventFields.end_day.optional(),
    start_time: eventFields.start_time.optional(),
    end_time: eventFields.end_time.optional(),
    currency: eventFields.currency.optional(),
    category_ids: eventFields.category_ids.optional(),
    is_published: z.boolean().optional(),
  })
  .strict()
  .superRefine(checkSchedule)
  .refine((value) => Object.keys(value).length > 0, { message: "至少要傳一個欄位" });

// ---------------------------------------------------------------------------
// 輸出格式
// ---------------------------------------------------------------------------

export interface EventRow {
  event_id: number;
  title: string;
  content: string | null;
  start_day: string | null;
  end_day: string | null;
  start_time: string | null;
  end_time: string | null;
  currency: string;
  category_ids: number[];
  is_published: boolean;
  is_host: boolean;
  member_count: number;
  invite_code: string | null;
  create_time: string;
  update_time: string;
}

/** Postgres 的 time 是 HH:mm:ss，API 用 HH:mm */
const hhmm = (value: string | null) => (value === null ? null : value.slice(0, 5));

/** 轉成 API 回應；invite_code 只有主揪看得到 */
export function toEvent(row: EventRow) {
  const event = {
    event_id: row.event_id,
    title: row.title,
    content: row.content,
    start_day: row.start_day,
    end_day: row.end_day,
    start_time: hhmm(row.start_time),
    end_time: hhmm(row.end_time),
    currency: row.currency,
    category_ids: row.category_ids,
    is_published: row.is_published,
    is_host: row.is_host,
    member_count: row.member_count,
    create_time: isoUtc(row.create_time),
    update_time: isoUtc(row.update_time),
  };
  return row.is_host ? { ...event, invite_code: row.invite_code } : event;
}

// ---------------------------------------------------------------------------
// 權限
// ---------------------------------------------------------------------------

export interface EventAccess {
  isHost: boolean;
  isPublished: boolean;
}

/** 登入者在活動中的身分；非成員或看不到的草稿一律 404 */
export async function requireEventAccess(memberId: number, eventId: number): Promise<EventAccess> {
  const rows = unwrap(await db().rpc("event_access", { p_member_id: memberId, p_event_id: eventId })) as
    | Array<{ is_host: boolean; is_published: boolean }>
    | null;
  const row = rows?.[0];
  if (!row) throw new ApiError("NOT_FOUND");
  return { isHost: row.is_host, isPublished: row.is_published };
}

/** 只有主揪可以操作；是成員但不是主揪回 403 */
export async function requireHost(memberId: number, eventId: number): Promise<EventAccess> {
  const access = await requireEventAccess(memberId, eventId);
  if (!access.isHost) throw new ApiError("FORBIDDEN");
  return access;
}

export async function getEvent(memberId: number, eventId: number) {
  const rows = unwrap(await db().rpc("get_event", { p_member_id: memberId, p_event_id: eventId })) as
    | EventRow[]
    | null;
  const row = rows?.[0];
  if (!row) throw new ApiError("NOT_FOUND");
  return toEvent(row);
}
