import { requireMemberId } from "@/lib/auth";
import { unwrap } from "@/lib/db-error";
import { UpdateEventBody, getEvent, requireHost } from "@/lib/events";
import { handler, noContent, ok } from "@/lib/http";
import { idParams, type RouteContext } from "@/lib/route-params";
import { db } from "@/lib/supabase";
import { parseBody } from "@/lib/validation";

type Context = RouteContext<"eventId">;

/** GET /api/v1/events/{event_id}：成員可看；未發布時僅主揪 */
export const GET = handler<Context>(async (request, context) => {
  const memberId = await requireMemberId(request);
  const { eventId } = await idParams(context, "eventId");
  return ok(await getEvent(memberId, eventId));
});

/** PATCH /api/v1/events/{event_id}：主揪修改或發布活動 */
export const PATCH = handler<Context>(async (request, context) => {
  const memberId = await requireMemberId(request);
  const { eventId } = await idParams(context, "eventId");
  await requireHost(memberId, eventId);
  const { category_ids, ...fields } = await parseBody(request, UpdateEventBody);

  unwrap(
    await db().rpc("update_event", {
      p_event_id: eventId,
      p_fields: fields,
      p_category_ids: category_ids ?? null,
    }),
  );
  return ok(await getEvent(memberId, eventId));
});

/** DELETE /api/v1/events/{event_id}：主揪刪除沒有帳單的活動 */
export const DELETE = handler<Context>(async (request, context) => {
  const memberId = await requireMemberId(request);
  const { eventId } = await idParams(context, "eventId");
  await requireHost(memberId, eventId);
  unwrap(await db().rpc("delete_event", { p_event_id: eventId }));
  return noContent();
});
