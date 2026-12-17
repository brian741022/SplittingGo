import { parseId } from "./validation";

/** Next.js 16 的動態路徑參數是 Promise */
export type RouteContext<K extends string> = { params: Promise<Record<K, string>> };

/** 取出並驗證路徑中的 ID；格式不對回 404 */
export async function idParams<K extends string>(context: RouteContext<K>, ...keys: K[]): Promise<Record<K, number>> {
  const params = await context.params;
  const result = {} as Record<K, number>;
  for (const key of keys) {
    result[key] = parseId(params[key]);
  }
  return result;
}
