import { z } from "zod";
import { requireMemberId } from "@/lib/auth";
import { unwrap } from "@/lib/db-error";
import { getEvent } from "@/lib/events";
import { handler, ok } from "@/lib/http";
import { db } from "@/lib/supabase";
import { parseBody } from "@/lib/validation";

const Body = z.object({
  invite_code: z.string().trim().min(1, "必填").max(32),
});

/** POST /api/v1/events/join：憑邀請碼加入已發布的活動；已加入者重複呼叫仍回 200 */
export const POST = handler(async (request) => {
  const memberId = await requireMemberId(request);
  const { invite_code } = await parseBody(request, Body);
  const eventId = unwrap(
    await db().rpc("join_event", { p_member_id: memberId, p_invite_code: invite_code }),
  ) as number;
  return ok(await getEvent(memberId, eventId));
});
