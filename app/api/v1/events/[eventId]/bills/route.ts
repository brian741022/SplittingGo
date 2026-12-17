import { z } from "zod";
import { requireMemberId } from "@/lib/auth";
import { BillBody, getBill, saveBill, toBills, type BillRow } from "@/lib/bills";
import { unwrap } from "@/lib/db-error";
import { requireEventAccess } from "@/lib/events";
import { created, handler, list } from "@/lib/http";
import { decodeCursor, paginate } from "@/lib/pagination";
import { idParams, type RouteContext } from "@/lib/route-params";
import { db } from "@/lib/supabase";
import { id, pagination, parseBody, parseQuery } from "@/lib/validation";

type Context = RouteContext<"eventId">;

const ListQuery = z.object({
  ...pagination,
  payer_id: z.coerce.number().pipe(id).optional(),
  member_id: z.coerce.number().pipe(id).optional(),
});

const Cursor = z.object({ id });

/** GET /api/v1/events/{event_id}/bills：由新到舊，可用 payer_id 或 member_id（分攤者）篩選 */
export const GET = handler<Context>(async (request, context) => {
  const memberId = await requireMemberId(request);
  const { eventId } = await idParams(context, "eventId");
  await requireEventAccess(memberId, eventId);
  const query = parseQuery(request, ListQuery);
  const after = decodeCursor(query.cursor, Cursor);

  const rows = unwrap(
    await db().rpc("list_bills", {
      p_event_id: eventId,
      p_limit: query.limit + 1,
      p_payer_id: query.payer_id ?? null,
      p_share_member_id: query.member_id ?? null,
      p_after_id: after?.id ?? null,
    }),
  ) as BillRow[];

  const page = paginate(rows, query.limit, (row) => ({ id: row.bill_id }));
  return list(await toBills(page.data), page.nextCursor);
});

/** POST /api/v1/events/{event_id}/bills：成員新增帳單與分攤，呼叫者記錄為建立者 */
export const POST = handler<Context>(async (request, context) => {
  const memberId = await requireMemberId(request);
  const { eventId } = await idParams(context, "eventId");
  await requireEventAccess(memberId, eventId);
  const body = await parseBody(request, BillBody);

  const billId = await saveBill(memberId, eventId, null, body);
  return created(await getBill(memberId, billId));
});
