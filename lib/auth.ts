import "server-only";
import { SignJWT, jwtVerify, errors as joseErrors } from "jose";
import { env } from "./env";
import { ApiError } from "./http";

const ISSUER = "splittinggo";
const AUDIENCE = "splittinggo-api";
export const ACCESS_TOKEN_TTL_SECONDS = 8 * 60 * 60;

const LINE_VERIFY_URL = "https://api.line.me/oauth2/v2.1/verify";

function secretKey(): Uint8Array {
  const secret = env.sessionJwtSecret;
  if (secret.length < 32) {
    throw new Error("SESSION_JWT_SECRET must be at least 32 characters");
  }
  return new TextEncoder().encode(secret);
}

// ---------------------------------------------------------------------------
// LINE ID token
// ---------------------------------------------------------------------------

export interface LineProfile {
  /** LINE 使用者 ID */
  sub: string;
  name?: string;
  picture?: string;
}

/**
 * 把 LIFF 取得的 ID token 送到 LINE 驗證。
 * LINE 會檢查簽章、有效期限與 client_id（LINE Login channel ID）。
 * 參考：https://developers.line.biz/en/docs/line-login/verify-id-token/
 */
export async function verifyLineIdToken(idToken: string, fetchImpl: typeof fetch = fetch): Promise<LineProfile> {
  let response: Response;
  try {
    response = await fetchImpl(LINE_VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ id_token: idToken, client_id: env.lineLoginChannelId }),
      signal: AbortSignal.timeout(5000),
    });
  } catch (error) {
    console.error("[auth] LINE verify request failed", error);
    throw new ApiError("INTERNAL_ERROR");
  }

  if (response.status === 400) {
    // token 無效、過期，或不是發給這個 channel
    throw new ApiError("UNAUTHENTICATED", "LINE 登入驗證失敗");
  }
  if (!response.ok) {
    console.error("[auth] LINE verify unexpected status", response.status);
    throw new ApiError("INTERNAL_ERROR");
  }

  const body = (await response.json()) as Record<string, unknown>;
  // LINE 已驗證 aud，這裡再確認一次，避免設定錯誤時接受其他 channel 的 token
  if (typeof body.sub !== "string" || body.sub === "" || body.aud !== env.lineLoginChannelId) {
    throw new ApiError("UNAUTHENTICATED", "LINE 登入驗證失敗");
  }

  return {
    sub: body.sub,
    name: typeof body.name === "string" ? body.name : undefined,
    picture: typeof body.picture === "string" ? body.picture : undefined,
  };
}

// ---------------------------------------------------------------------------
// API access token（只含 member_id）
// ---------------------------------------------------------------------------

export async function signAccessToken(memberId: number): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(String(memberId))
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(secretKey());
}

export async function verifyAccessToken(token: string): Promise<number> {
  try {
    const { payload } = await jwtVerify(token, secretKey(), {
      algorithms: ["HS256"],
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    const memberId = Number(payload.sub);
    if (!Number.isSafeInteger(memberId) || memberId <= 0) {
      throw new ApiError("UNAUTHENTICATED");
    }
    return memberId;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof joseErrors.JOSEError) throw new ApiError("UNAUTHENTICATED");
    throw error;
  }
}

/** 從 Authorization: Bearer <token> 取得登入者的 member_id，沒有或無效回 401 */
export async function requireMemberId(request: Request): Promise<number> {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match?.[1]) throw new ApiError("UNAUTHENTICATED");
  return verifyAccessToken(match[1]);
}
