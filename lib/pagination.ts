import { z } from "zod";
import { ApiError } from "./http";

/**
 * 游標是不透明字串：把最後一筆的排序鍵編成 base64url JSON。
 * 前端只需原封不動傳回 next_cursor。
 */
export function encodeCursor(value: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

export function decodeCursor<S extends z.ZodType>(cursor: string | undefined, schema: S): z.infer<S> | undefined {
  if (cursor === undefined) return undefined;
  try {
    const raw: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    const result = schema.safeParse(raw);
    if (result.success) return result.data;
  } catch {
    // 落到下面的錯誤
  }
  throw new ApiError("VALIDATION_ERROR", undefined, { cursor: "cursor 無效" });
}

/**
 * 查詢時多取一筆判斷是否還有下一頁。
 * rows 長度為 limit + 1 時，回傳前 limit 筆與下一頁游標。
 */
export function paginate<T>(rows: T[], limit: number, cursorOf: (row: T) => Record<string, unknown>) {
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page.at(-1);
  return {
    data: page,
    nextCursor: hasMore && last !== undefined ? encodeCursor(cursorOf(last)) : null,
  };
}
