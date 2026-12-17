import { z } from "zod";
import { requireMemberId } from "@/lib/auth";
import { unwrap } from "@/lib/db-error";
import { requireEventAccess } from "@/lib/events";
import { handler, list } from "@/lib/http";
import { toEventMember, type EventMemberRow } from "@/lib/event-members";
import { decodeCursor, paginate } from "@/lib/pagination";
import { idParams, type RouteContext } from "@/lib/route-params";
import { db } from "@/lib/supabase";
import { id, pagination, parseQuery } from "@/lib/validation";

const Cursor = z.object({ t: z.string().min(1).max(40), id });

/** GET /api/v1/events/{event_id}/members：依加入時間排列 */
export const GET = handler<RouteContext<"eventId">>(async (request, context) => {
  const memberId = await requireMemberId(request);
  const { eventId } = await idParams(context, "eventId");
  await requireEventAccess(memberId, eventId);
  const query = parseQuery(request, z.object(pagination));
  const after = decodeCursor(query.cursor, Cursor);

  const rows = unwrap(
    await db().rpc("list_event_members", {
      p_event_id: eventId,
      p_limit: query.limit + 1,
      p_after_time: after?.t ?? null,
      p_after_id: after?.id ?? null,
    }),
  ) as EventMemberRow[];

  const page = paginate(rows, query.limit, (row) => ({ t: row.join_time, id: row.member_id }));
  return list(page.data.map(toEventMember), page.nextCursor);
});
