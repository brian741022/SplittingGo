import "server-only";
import { z } from "zod";
import { assertImageUploaded, isImagePathFormat, signImageUrls } from "./bill-images";
import { unwrap } from "./db-error";
import { ApiError, isoUtc } from "./http";
import { db } from "./supabase";
import { amount, id, trimmedText } from "./validation";

// ---------------------------------------------------------------------------
// 輸入格式
// ---------------------------------------------------------------------------

const MAX_SHARES = 100;

const uniqueIds = (ids: number[]) => new Set(ids).size === ids.length;

const EqualSplit = z
  .object({
    mode: z.literal("equal"),
    member_ids: z.array(id).min(1, "至少要有一位分攤者").max(MAX_SHARES).refine(uniqueIds, "分攤者不可重複"),
  })
  .strict();

const CustomSplit = z
  .object({
    mode: z.literal("custom"),
    shares: z
      .array(
        z
          .object({
            member_id: id,
            charge: z.number().int("必須是整數").min(0, "不可為負數").max(Number.MAX_SAFE_INTEGER),
          })
          .strict(),
      )
      .min(1, "至少要有一位分攤者")
      .max(MAX_SHARES)
      .refine((shares) => uniqueIds(shares.map((s) => s.member_id)), "分攤者不可重複"),
  })
  .strict();

export const BillBody = z
  .object({
    title: trimmedText(100),
    payer_id: id,
    total: amount,
    content: z.string().max(2000).nullable().optional(),
    image_path: z.string().refine(isImagePathFormat, "圖片路徑無效").nullable().optional(),
    split: z.discriminatedUnion("mode", [EqualSplit, CustomSplit], { error: "mode 必須是 equal 或 custom" }),
  })
  .strict();

export type BillInput = z.infer<typeof BillBody>;

/** 自訂分攤的合計必須等於總額（422），再轉成資料庫函式的格式 */
export function toSplitArgs(input: BillInput) {
  if (input.split.mode === "equal") {
    return { p_is_equal: true, p_split: input.split.member_ids.map((member_id) => ({ member_id })) };
  }
  const sum = input.split.shares.reduce((acc, s) => acc + s.charge, 0);
  if (sum !== input.total) throw new ApiError("SHARES_MISMATCH");
  return { p_is_equal: false, p_split: input.split.shares };
}

// ---------------------------------------------------------------------------
// 輸出格式
// ---------------------------------------------------------------------------

export interface BillRow {
  bill_id: number;
  event_id: number;
  title: string;
  payer_id: number;
  currency: string;
  total: number;
  content: string | null;
  image_path: string | null;
  is_equal: boolean;
  shares: Array<{ member_id: number; charge: number | null }>;
  created_by: number;
  create_time: string;
  update_time: string;
}

export function toBill(row: BillRow, imageUrls: Map<string, string>) {
  const createTime = isoUtc(row.create_time);
  const updateTime = isoUtc(row.update_time);
  return {
    bill_id: row.bill_id,
    event_id: row.event_id,
    title: row.title,
    payer_id: row.payer_id,
    currency: row.currency,
    total: row.total,
    content: row.content,
    // 更新帳單時要原樣送回 image_path 才會保留圖片，所以也回傳路徑
    image_path: row.image_path,
    image_url: row.image_path ? (imageUrls.get(row.image_path) ?? null) : null,
    split_mode: row.is_equal ? "equal" : "custom",
    shares: row.shares,
    created_by: row.created_by,
    create_time: createTime,
    // 從未修改過時為 null
    update_time: updateTime === createTime ? null : updateTime,
  };
}

export async function toBills(rows: BillRow[]) {
  const urls = await signImageUrls(rows.map((r) => r.image_path));
  return rows.map((row) => toBill(row, urls));
}

// ---------------------------------------------------------------------------
// 存取
// ---------------------------------------------------------------------------

/** 取得帳單原始資料；非活動成員或不存在都回 404 */
export async function getBillRow(memberId: number, billId: number): Promise<BillRow> {
  const rows = unwrap(await db().rpc("get_bill", { p_member_id: memberId, p_bill_id: billId })) as BillRow[] | null;
  const row = rows?.[0];
  if (!row) throw new ApiError("NOT_FOUND");
  return row;
}

export async function getBill(memberId: number, billId: number) {
  const [bill] = await toBills([await getBillRow(memberId, billId)]);
  return bill!;
}

/** 新增（billId 為 null）或整筆更新帳單，回傳 bill_id */
export async function saveBill(actorId: number, eventId: number, billId: number | null, input: BillInput) {
  const split = toSplitArgs(input);
  if (input.image_path) await assertImageUploaded(eventId, input.image_path);

  return unwrap(
    await db().rpc("save_bill", {
      p_actor_id: actorId,
      p_event_id: eventId,
      p_bill_id: billId,
      p_title: input.title,
      p_payer_id: input.payer_id,
      p_total: input.total,
      ...split,
      p_content: input.content ?? null,
      p_image_path: input.image_path ?? null,
    }),
  ) as number;
}
