/** access token 存在 sessionStorage，關掉 LIFF 視窗就清除 */
const KEY = "splittinggo.access_token";

export function loadToken(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function saveToken(token: string): void {
  try {
    sessionStorage.setItem(KEY, token);
  } catch {
    // 無痕模式等情況存不了，只放在記憶體
  }
}

export function clearToken(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // 忽略
  }
}
