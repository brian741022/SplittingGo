import { beforeEach, describe, expect, it, vi } from "vitest";

// ---- 模擬 Supabase：只實作這兩個端點用到的查詢 ----
type Row = { member_id: number; line_user_id: string; display_name: string; picture_url: string | null };
const members: Row[] = [];

function memberTable() {
  return {
    upsert(values: Omit<Row, "member_id">) {
      let row = members.find((m) => m.line_user_id === values.line_user_id);
      if (row) Object.assign(row, values);
      else members.push((row = { member_id: members.length + 1, ...values }));
      const result = row;
      return { select: () => ({ single: async () => ({ data: { ...result }, error: null }) }) };
    },
    select() {
      return {
        eq: (_col: string, value: number) => ({
          maybeSingle: async () => ({ data: members.find((m) => m.member_id === value) ?? null, error: null }),
        }),
      };
    },
  };
}

vi.mock("@/lib/supabase", () => ({
  db: () => ({ from: (table: string) => (table === "member" ? memberTable() : undefined) }),
}));

const { POST: login } = await import("@/app/api/v1/auth/line/route");
const { GET: me } = await import("@/app/api/v1/me/route");

const lineResponse = (body: Record<string, unknown>, status = 200) =>
  vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(body, { status }));

const loginRequest = (body: unknown) =>
  new Request("http://x/api/v1/auth/line", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  members.length = 0;
  vi.restoreAllMocks();
});

describe("POST /auth/line", () => {
  it("creates the member, returns a token, and never exposes line_user_id", async () => {
    lineResponse({ aud: "1234567890", sub: "Uabc", name: "小明", picture: "https://p/1" });
    const res = await login(loginRequest({ id_token: "tok" }), {});
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.expires_in).toBe(28800);
    expect(body.data.member).toEqual({ member_id: 1, display_name: "小明", picture_url: "https://p/1" });
    expect(JSON.stringify(body)).not.toContain("Uabc");

    const meRes = await me(new Request("http://x", { headers: { Authorization: `Bearer ${body.data.access_token}` } }), {});
    expect(meRes.status).toBe(200);
    expect((await meRes.json()).data).toEqual(body.data.member);
  });

  it("reuses the member on later logins and updates the profile", async () => {
    lineResponse({ aud: "1234567890", sub: "Uabc", name: "小明" });
    await login(loginRequest({ id_token: "tok" }), {});
    lineResponse({ aud: "1234567890", sub: "Uabc", name: "小明明" });
    const body = await (await login(loginRequest({ id_token: "tok2" }), {})).json();
    expect(members).toHaveLength(1);
    expect(body.data.member.display_name).toBe("小明明");
  });

  it("rejects a missing id_token without calling LINE", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const res = await login(loginRequest({}), {});
    expect(res.status).toBe(400);
    expect((await res.json()).error.fields).toHaveProperty("id_token");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns 401 for a token LINE rejects", async () => {
    lineResponse({ error: "invalid_request" }, 400);
    const res = await login(loginRequest({ id_token: "bad" }), {});
    expect(res.status).toBe(401);
    expect(members).toHaveLength(0);
  });
});

describe("GET /me", () => {
  it("requires a token", async () => {
    const res = await me(new Request("http://x"), {});
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("UNAUTHENTICATED");
  });

  it("returns 401 when the member no longer exists", async () => {
    const { signAccessToken } = await import("@/lib/auth");
    const token = await signAccessToken(99);
    const res = await me(new Request("http://x", { headers: { Authorization: `Bearer ${token}` } }), {});
    expect(res.status).toBe(401);
  });
});
