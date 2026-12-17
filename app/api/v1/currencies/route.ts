import { requireMemberId } from "@/lib/auth";
import { CURRENCIES, DEFAULT_CURRENCY } from "@/lib/currencies";
import { handler, ok } from "@/lib/http";

/** GET /api/v1/currencies：可選幣別。decimals 是小數位數，前端用來換算顯示金額 */
export const GET = handler(async (request) => {
  await requireMemberId(request);
  return ok(CURRENCIES.map((c) => ({ ...c, is_default: c.code === DEFAULT_CURRENCY })));
});
