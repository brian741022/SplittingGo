import { z } from "zod";
import { requireMemberId } from "@/lib/auth";
import { unwrap } from "@/lib/db-error";
import { CreateEventBody, getEvent, toEvent, type EventRow } from "@/lib/events";
import { created, handler, list } from "@/lib/http";
import { withInviteCode } from "@/lib/invite-code";
import { decodeCursor, paginate } from "@/lib/pagination";
import { db } from "@/lib/supabase";
import { date, id, pagination, parseBody, parseQuery } from "@/lib/validation";

const ListQuery = z.object({
  ...pagination,
  category_id: z.coerce.number().pipe(id).optional(),
  is_published: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
});

const Cursor = z.object({ d: date.nullable(), id });

/** GET /api/v1/events：列出我參加的活動，依開始日期由新到舊 */
export const GET = handler(async (request) => {
  const memberId = await requireMemberId(request);
  const query = parseQuery(request, ListQuery);
  const after = decodeCursor(query.cursor, Cursor);

  const rows = unwrap(
    await db().rpc("list_events", {
      p_member_id: memberId,
      p_limit: query.limit + 1,
      p_category_id: query.category_id ?? null,
      p_is_published: query.is_published ?? null,
      p_after_day: after?.d ?? null,
      p_after_id: after?.id ?? null,
    }),
  ) as EventRow[];

  const page = paginate(rows, query.limit, (row) => ({ d: row.start_day, id: row.event_id }));
  return list(page.data.map(toEvent), page.nextCursor);
});

/** POST /api/v1/events：建立未發布的活動，建立者成為主揪 */
export const POST = handler(async (request) => {
  const memberId = await requireMemberId(request);
  const body = await parseBody(request, CreateEventBody);

  const eventId = unwrap(
    await withInviteCode((code) =>
      db().rpc("create_event", {
        p_member_id: memberId,
        p_title: body.title,
        p_invite_code: code,
        p_content: body.content ?? null,
        p_start_day: body.start_day ?? null,
        p_end_day: body.end_day ?? null,
        p_start_time: body.start_time ?? null,
        p_end_time: body.end_time ?? null,
        p_category_ids: body.category_ids ?? null,
        p_currency: body.currency ?? null,
      }),
    ),
  ) as number;

  return created(await getEvent(memberId, eventId));
});
