import type { Liff } from "@line/liff";

/** LIFF ID 由 LINE Developers 後台產生，屬於公開資訊 */
export const LIFF_ID = process.env.NEXT_PUBLIC_LIFF_ID ?? "";

let ready: Promise<Liff> | null = null;

/** 初始化 LIFF（整個頁面只做一次）。SDK 用到 window，所以動態載入。 */
export function initLiff(): Promise<Liff> {
  ready ??= (async () => {
    if (!LIFF_ID) throw new Error("尚未設定 NEXT_PUBLIC_LIFF_ID");
    try {
      const { default: liff } = await import("@line/liff");
      await liff.init({ liffId: LIFF_ID });
      return liff;
    } catch (error) {
      console.error("LIFF 初始化失敗", error);
      throw new Error("無法連線到 LINE，請確認網路後再試一次");
    }
  })();
  ready.catch(() => {
    ready = null;
  });
  return ready;
}

const REDIRECT_KEY = "splittinggo.login_redirect_at";
/** 這段時間內又要再跳轉登入，視為登入失敗，避免無限迴圈 */
const REDIRECT_LOOP_MS = 60_000;

export class LoginLoopError extends Error {
  constructor() {
    super("LINE 登入沒有成功，請關閉後重新開啟");
    this.name = "LoginLoopError";
  }
}

/**
 * 跳轉到 LINE 登入，登入完成後回到目前頁面。
 * 回傳的 Promise 不會完成，因為頁面即將離開。
 */
export function redirectToLogin(liff: Liff): Promise<never> {
  let last = 0;
  try {
    last = Number(sessionStorage.getItem(REDIRECT_KEY) ?? 0);
    sessionStorage.setItem(REDIRECT_KEY, String(Date.now()));
  } catch {
    // 忽略
  }
  if (Date.now() - last < REDIRECT_LOOP_MS) {
    return Promise.reject(new LoginLoopError());
  }
  // 已登入但 ID token 過期或被拒：先登出才能拿到新的 ID token
  if (liff.isLoggedIn()) liff.logout();
  liff.login({ redirectUri: window.location.href });
  return new Promise<never>(() => {});
}

/** 取得仍有效的 ID token；沒有登入或已過期時回 null */
export function getValidIdToken(liff: Liff): string | null {
  if (!liff.isLoggedIn()) return null;
  const token = liff.getIDToken();
  const decoded = liff.getDecodedIDToken();
  if (!token || !decoded) return null;
  // 預留 30 秒，避免送到伺服器時剛好過期
  if (!decoded.exp || decoded.exp * 1000 < Date.now() + 30_000) return null;
  return token;
}
