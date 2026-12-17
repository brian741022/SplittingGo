import { afterEach, describe, expect, it, vi } from "vitest";
import { SignJWT } from "jose";
import { requireMemberId, signAccessToken, verifyAccessToken, verifyLineIdToken } from "@/lib/auth";
import { ApiError } from "@/lib/http";

const bearer = (token: string) => new Request("http://x", { headers: { Authorization: `Bearer ${token}` } });

afterEach(() => {
  vi.useRealTimers();
});

describe("access token", () => {
  it("round-trips the member id", async () => {
    const token = await signAccessToken(42);
    await expect(verifyAccessToken(token)).resolves.toBe(42);
    await expect(requireMemberId(bearer(token))).resolves.toBe(42);
  });

  it("expires after eight hours", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-16T00:00:00Z"));
    const token = await signAccessToken(1);
    vi.setSystemTime(new Date("2026-12-16T07:59:00Z"));
    await expect(verifyAccessToken(token)).resolves.toBe(1);
    vi.setSystemTime(new Date("2026-12-16T08:00:01Z"));
    await expect(verifyAccessToken(token)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });

  it("rejects tokens signed with another secret, tampered, or missing", async () => {
    const forged = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("1")
      .setIssuer("splittinggo")
      .setAudience("splittinggo-api")
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode("another-secret-that-is-also-long-enough"));
    await expect(verifyAccessToken(forged)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });

    const token = await signAccessToken(1);
    const tampered = token.slice(0, -2) + (token.endsWith("AA") ? "BB" : "AA");
    await expect(verifyAccessToken(tampered)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });

    await expect(requireMemberId(new Request("http://x"))).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    await expect(requireMemberId(bearer(""))).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    await expect(verifyAccessToken("not-a-jwt")).rejects.toBeInstanceOf(ApiError);
  });

  it("rejects an unsigned token", async () => {
    const header = Buffer.from(JSON.stringify({ alg: "none" })).toString("base64url");
    const payload = Buffer.from(
      JSON.stringify({ sub: "1", iss: "splittinggo", aud: "splittinggo-api", exp: Date.now() / 1000 + 600 }),
    ).toString("base64url");
    await expect(verifyAccessToken(`${header}.${payload}.`)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });
});

describe("verifyLineIdToken", () => {
  const lineOk = (body: Record<string, unknown>) =>
    vi.fn(async () => Response.json({ iss: "https://access.line.me", aud: "1234567890", ...body }));

  it("posts the token and channel id as a form", async () => {
    const fetchMock = lineOk({ sub: "U123", name: "小明", picture: "https://p" });
    await expect(verifyLineIdToken("tok", fetchMock as unknown as typeof fetch)).resolves.toEqual({
      sub: "U123",
      name: "小明",
      picture: "https://p",
    });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.line.me/oauth2/v2.1/verify");
    expect(init.method).toBe("POST");
    const form = new URLSearchParams(init.body as URLSearchParams);
    expect(form.get("id_token")).toBe("tok");
    expect(form.get("client_id")).toBe("1234567890");
  });

  it("returns 401 when LINE rejects the token", async () => {
    const fetchMock = vi.fn(async () => Response.json({ error: "invalid_request", error_description: "IdToken expired." }, { status: 400 }));
    await expect(verifyLineIdToken("tok", fetchMock as unknown as typeof fetch)).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
    });
  });

  it("returns 401 when the audience does not match", async () => {
    const fetchMock = lineOk({ sub: "U123", aud: "999" });
    await expect(verifyLineIdToken("tok", fetchMock as unknown as typeof fetch)).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
    });
  });

  it("returns 500 when LINE cannot be reached", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(verifyLineIdToken("tok", fetchMock as unknown as typeof fetch)).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
    });
    spy.mockRestore();
  });
});
