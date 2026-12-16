import { z } from "zod";
import { ApiError, zodFields } from "./http";

/** 讀取並驗證 JSON 本文；不是 JSON 或欄位錯誤都回 400 VALIDATION_ERROR */
export async function parseBody<S extends z.ZodType>(request: Request, schema: S): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ApiError("VALIDATION_ERROR", "請求本文必須是 JSON");
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new ApiError("VALIDATION_ERROR", undefined, zodFields(result.error));
  }
  return result.data;
}

/** 驗證查詢字串；同名參數只取第一個 */
export function parseQuery<S extends z.ZodType>(request: Request, schema: S): z.infer<S> {
  const params = new URL(request.url).searchParams;
  const raw: Record<string, string> = {};
  for (const [key, value] of params) {
    raw[key] ??= value;
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new ApiError("VALIDATION_ERROR", undefined, zodFields(result.error));
  }
  return result.data;
}

/** 驗證路徑參數中的 ID；格式不對視為不存在 */
export function parseId(value: string | undefined): number {
  if (value === undefined || !/^[1-9][0-9]{0,15}$/.test(value)) {
    throw new ApiError("NOT_FOUND");
  }
  const id = Number(value);
  if (!Number.isSafeInteger(id)) throw new ApiError("NOT_FOUND");
  return id;
}

// ---------------------------------------------------------------------------
// 共用欄位
// ---------------------------------------------------------------------------

export const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

/** YYYY-MM-DD，且必須是真實存在的日期 */
export const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式須為 YYYY-MM-DD")
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
  }, "日期不存在");

/** HH:mm（00:00–23:59） */
export const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "時間格式須為 HH:mm");

/** 金額：正整數，以幣別最小單位表示 */
export const amount = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

export const trimmedText = (max: number) =>
  z
    .string()
    .trim()
    .min(1, "不可為空白")
    .max(max, `最多 ${max} 個字`);

/** 分頁參數：limit 預設 20、上限 100 */
export const pagination = {
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().min(1).optional(),
};
