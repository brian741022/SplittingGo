import { requireMemberId } from "@/lib/auth";
import { removeImage } from "@/lib/bill-images";
import { BillBody, getBill, getBillRow, saveBill } from "@/lib/bills";
import { unwrap } from "@/lib/db-error";
import { ApiError, handler, noContent, ok } from "@/lib/http";
import { idParams, type RouteContext } from "@/lib/route-params";
import { db } from "@/lib/supabase";
import { parseBody } from "@/lib/validation";

type Context = RouteContext<"billId">;

/** GET /api/v1/bills/{bill_id}：活動成員可看 */
export const GET = handler<Context>(async (request, context) => {
  const memberId = await requireMemberId(request);
  const { billId } = await idParams(context, "billId");
  return ok(await getBill(memberId, billId));
});

/** PUT /api/v1/bills/{bill_id}：建立者整筆更新帳單與分攤 */
export const PUT = handler<Context>(async (request, context) => {
  const memberId = await requireMemberId(request);
  const { billId } = await idParams(context, "billId");
  const current = await getBillRow(memberId, billId);
  if (current.created_by !== memberId) throw new ApiError("FORBIDDEN");
  const body = await parseBody(request, BillBody);

  await saveBill(memberId, current.event_id, billId, body);
  if (current.image_path && current.image_path !== (body.image_path ?? null)) {
    await removeImage(current.image_path);
  }
  return ok(await getBill(memberId, billId));
});

/** DELETE /api/v1/bills/{bill_id}：建立者刪除帳單與分攤 */
export const DELETE = handler<Context>(async (request, context) => {
  const memberId = await requireMemberId(request);
  const { billId } = await idParams(context, "billId");
  const current = await getBillRow(memberId, billId);
  if (current.created_by !== memberId) throw new ApiError("FORBIDDEN");

  unwrap(await db().rpc("delete_bill", { p_actor_id: memberId, p_bill_id: billId }));
  await removeImage(current.image_path);
  return noContent();
});
