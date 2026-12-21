"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createApiClient, type ApiClient } from "./api-client";
import { ApiRequestError, errorMessage } from "./errors";
import { getValidIdToken, initLiff, LIFF_ID, redirectToLogin } from "./liff";
import { clearToken, loadToken, saveToken } from "./session";
import type { Currency, LoginResult, Member } from "./types";
import { ErrorScreen, LoadingScreen } from "./components/screens";

export const API_BASE = "/api/v1";

interface Session {
  api: ApiClient;
  me: Member;
  currencies: Currency[];
}

type State = { status: "loading" } | { status: "error"; message: string } | ({ status: "ready" } & Session);

const SessionContext = createContext<Session | null>(null);

/** 用 LIFF 的 ID token 換 access token；ID token 無效時改走 LINE 登入 */
async function loginWithLine(): Promise<LoginResult> {
  const liff = await initLiff();
  const idToken = getValidIdToken(liff);
  if (!idToken) return redirectToLogin(liff);

  let response: Response;
  try {
    response = await fetch(`${API_BASE}/auth/line`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ id_token: idToken }),
      cache: "no-store",
    });
  } catch {
    throw new ApiRequestError(0, "NETWORK_ERROR", "fetch 失敗");
  }
  // LINE 不接受這個 ID token（例如已過期）：重新登入
  if (response.status === 401) return redirectToLogin(liff);
  const body = (await response.json().catch(() => null)) as { data?: LoginResult } | null;
  if (!response.ok || !body?.data) {
    throw new ApiRequestError(response.status, "INTERNAL_ERROR", "登入失敗");
  }
  saveToken(body.data.access_token);
  return body.data;
}

/**
 * 所有頁面共用的登入狀態。
 * 流程：LIFF 初始化 → 有 access token 就直接用，沒有或過期（401）就用 ID token 換新的。
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const tokenRef = useRef<string | null>(null);
  const refreshing = useRef<Promise<string> | null>(null);

  const refreshToken = useCallback(() => {
    clearToken();
    refreshing.current ??= loginWithLine()
      .then((result) => {
        tokenRef.current = result.access_token;
        return result.access_token;
      })
      .finally(() => {
        refreshing.current = null;
      });
    return refreshing.current;
  }, []);

  const api = useMemo(
    () => createApiClient({ baseUrl: API_BASE, getToken: () => tokenRef.current, refreshToken }),
    [refreshToken],
  );

  const start = useCallback(async () => {
    setState({ status: "loading" });
    try {
      if (!LIFF_ID) throw new Error("尚未設定 LIFF ID（NEXT_PUBLIC_LIFF_ID），請聯絡管理者");
      const liff = await initLiff();
      if (!liff.isLoggedIn()) await redirectToLogin(liff);
      tokenRef.current = loadToken();
      // 沒有 token 時，第一個請求會收到 401 並自動登入
      const [me, currencies] = await Promise.all([
        api.request<Member>("GET", "/me"),
        api.request<Currency[]>("GET", "/currencies"),
      ]);
      setState({ status: "ready", api, me, currencies });
    } catch (error) {
      // 自訂的錯誤訊息都是中文；其他未預期的錯誤用通用說明
      const message = error instanceof Error && !(error instanceof ApiRequestError) ? error.message : errorMessage(error);
      setState({ status: "error", message });
    }
  }, [api]);

  useEffect(() => {
    void start();
  }, [start]);

  if (state.status === "loading") return <LoadingScreen />;
  if (state.status === "error") return <ErrorScreen message={state.message} onRetry={() => void start()} />;

  const session: Session = { api: state.api, me: state.me, currencies: state.currencies };
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

/** 取得登入者、API 與幣別清單；只能在 AuthProvider 底下使用 */
export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession 必須在 AuthProvider 內使用");
  return session;
}

/** 依代碼找幣別；找不到時以 0 位小數處理 */
export function useCurrency(code: string): Currency {
  const { currencies } = useSession();
  return currencies.find((c) => c.code === code) ?? { code, name: code, decimals: 0 };
}
