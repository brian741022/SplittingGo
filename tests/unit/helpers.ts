import { signAccessToken } from "@/lib/auth";

export async function authed(memberId: number, url: string, init: RequestInit = {}) {
  const token = await signAccessToken(memberId);
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body !== undefined) headers.set("Content-Type", "application/json");
  return new Request(`http://localhost${url}`, { ...init, headers });
}

export const json = (body: unknown) => JSON.stringify(body);

export const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });
