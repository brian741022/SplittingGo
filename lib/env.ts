import "server-only";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value;
}

/** 伺服器端設定。只在第一次讀取時檢查，避免 build 時就要求所有變數。 */
export const env = {
  get supabaseUrl() {
    return required("SUPABASE_URL");
  },
  get supabaseSecretKey() {
    return required("SUPABASE_SECRET_KEY");
  },
  get lineLoginChannelId() {
    return required("LINE_LOGIN_CHANNEL_ID");
  },
  get sessionJwtSecret() {
    return required("SESSION_JWT_SECRET");
  },
};
