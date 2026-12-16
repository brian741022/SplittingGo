import { requireMemberId } from "@/lib/auth";
import { handler, ok } from "@/lib/http";
import { getMember } from "@/lib/members";

/** GET /api/v1/me：取得自己的資料 */
export const GET = handler(async (request) => {
  const memberId = await requireMemberId(request);
  return ok(await getMember(memberId));
});
