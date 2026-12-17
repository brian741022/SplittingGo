import { requireMemberId } from "@/lib/auth";
import { unwrap } from "@/lib/db-error";
import { requireEventAccess } from "@/lib/events";
import { ApiError, handler, ok } from "@/lib/http";
import { idParams, type RouteContext } from "@/lib/route-params";
import { settle, type SettlementInput } from "@/lib/settlement";
import { db } from "@/lib/supabase";

/**
 * GET /api/v1/events/{event_id}/settlement：餘額與轉帳建議
 * 每次即時計算，不寫入資料庫；帳單異動後，餘數可能改由其他人負擔。
 */
export const GET = handler<RouteContext<"eventId">>(async (request, context) => {
  const memberId = await requireMemberId(request);
  const { eventId } = await idParams(context, "eventId");
  await requireEventAccess(memberId, eventId);

  const data = unwrap(await db().rpc("settlement_data", { p_event_id: eventId })) as SettlementInput | null;
  if (!data) throw new ApiError("NOT_FOUND");
  return ok(settle(data));
});
