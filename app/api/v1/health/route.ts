import { db } from "@/lib/supabase";
import { handler, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

const ENV_NAMES = ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "LINE_LOGIN_CHANNEL_ID", "SESSION_JWT_SECRET"] as const;
const BUCKET = "bill-images";

type Check = "ok" | "skipped" | { error: string };

/** 只回傳錯誤代碼，不回傳訊息，避免洩漏內部資訊 */
function failure(error: unknown): { error: string } {
  if (error && typeof error === "object") {
    const e = error as { code?: unknown; status?: unknown; statusCode?: unknown };
    for (const value of [e.code, e.statusCode, e.status]) {
      if (typeof value === "string" || typeof value === "number") return { error: String(value) };
    }
  }
  return { error: "UNKNOWN" };
}

/**
 * GET /api/v1/health：公開的部署檢查，不需登入。
 * 只回報環境變數「有沒有設」與資料庫、Storage 能不能連，不回傳任何值或錯誤訊息。
 */
export const GET = handler(async () => {
  const envCheck = Object.fromEntries(ENV_NAMES.map((name) => [name, Boolean(process.env[name])])) as Record<
    (typeof ENV_NAMES)[number],
    boolean
  >;
  const canConnect = envCheck.SUPABASE_URL && envCheck.SUPABASE_SECRET_KEY;

  let database: Check = "skipped";
  let storage: Check = "skipped";
  if (canConnect) {
    try {
      // 用不存在的 id 呼叫查詢函式：成功代表金鑰有效、函式已建立
      const { error } = await db().rpc("event_access", { p_member_id: 0, p_event_id: 0 });
      database = error ? failure(error) : "ok";
    } catch (error) {
      database = failure(error);
    }
    try {
      const { error } = await db().storage.getBucket(BUCKET);
      storage = error ? failure(error) : "ok";
    } catch (error) {
      storage = failure(error);
    }
  }

  const healthy = Object.values(envCheck).every(Boolean) && database === "ok" && storage === "ok";
  return ok({ ok: healthy, checks: { env: envCheck, database, storage } }, healthy ? 200 : 503);
});
