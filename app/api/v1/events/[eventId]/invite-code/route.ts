import { requireMemberId } from "@/lib/auth";
import { unwrap } from "@/lib/db-error";
import { requireHost } from "@/lib/events";
import { handler, ok } from "@/lib/http";
import { withInviteCode } from "@/lib/invite-code";
import { idParams, type RouteContext } from "@/lib/route-params";
import { db } from "@/lib/supabase";

/** POST /api/v1/events/{event_id}/invite-code：主揪產生新邀請碼，舊碼立即失效 */
export const POST = handler<RouteContext<"eventId">>(async (request, context) => {
  const memberId = await requireMemberId(request);
  const { eventId } = await idParams(context, "eventId");
  await requireHost(memberId, eventId);

  const row = unwrap(
    await withInviteCode((code) =>
      db().from("event").update({ invite_code: code }).eq("event_id", eventId).select("invite_code").single(),
    ),
  ) as { invite_code: string };
  return ok({ invite_code: row.invite_code });
});
