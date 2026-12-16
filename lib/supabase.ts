import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";

let client: SupabaseClient | undefined;

/**
 * 伺服器專用的 Supabase client，使用 secret key，會略過 RLS。
 * 只能在 Route Handler 等伺服器程式中使用，權限檢查由 API 負責。
 */
export function db(): SupabaseClient {
  client ??= createClient(env.supabaseUrl, env.supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}
