import { z } from "zod";
import { requireMemberId } from "@/lib/auth";
import { unwrap } from "@/lib/db-error";
import { getEventMember } from "@/lib/event-members";
import { requireEventAccess, requireHost } from "@/lib/events";
import { ApiError, handler, noContent, ok } from "@/lib/http";
import { idParams, type RouteContext } from "@/lib/route-params";
import { db } from "@/lib/supabase";
import { parseBody } from "@/lib/validation";

type Context = RouteContext<"eventId" | "memberId">;

const Body = z.object({ is_host: z.boolean() }).strict();

/** PATCH /api/v1/events/{event_id}/members/{member_id}：主揪設定或取消主揪 */
export const PATCH = handler<Context>(async (request, context) => {
  const actorId = await requireMemberId(request);
  const { eventId, memberId } = await idParams(context, "eventId", "memberId");
  await requireHost(actorId, eventId);
  const { is_host } = await parseBody(request, Body);

  unwrap(await db().rpc("set_event_host", { p_event_id: eventId, p_member_id: memberId, p_is_host: is_host }));
  return ok(await getEventMember(eventId, memberId));
});

/** DELETE /api/v1/events/{event_id}/members/{member_id}：主揪移除成員，或成員自行退出 */
export const DELETE = handler<Context>(async (request, context) => {
  const actorId = await requireMemberId(request);
  const { eventId, memberId } = await idParams(context, "eventId", "memberId");
  const access = await requireEventAccess(actorId, eventId);
  if (memberId !== actorId && !access.isHost) throw new ApiError("FORBIDDEN");

  unwrap(await db().rpc("remove_event_member", { p_event_id: eventId, p_member_id: memberId }));
  return noContent();
});
