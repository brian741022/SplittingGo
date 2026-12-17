import { requireMemberId } from "@/lib/auth";
import { buildCategoryTree, type CategoryRow } from "@/lib/categories";
import { unwrap } from "@/lib/db-error";
import { handler, ok } from "@/lib/http";
import { db } from "@/lib/supabase";

/** GET /api/v1/categories：未刪除的分類樹。分類由管理者在 Supabase 後台維護 */
export const GET = handler(async (request) => {
  await requireMemberId(request);
  const rows = unwrap(
    await db().from("category").select("category_id, name, parent").eq("is_delete", false).order("category_id"),
  ) as CategoryRow[];
  return ok(buildCategoryTree(rows));
});
