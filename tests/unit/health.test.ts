import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fake, ok as dbOk, dbError } from "./fake-db";

vi.mock("@/lib/supabase", async () => {
  const { fake } = await import("./fake-db");
  return { db: () => fake.client };
});

const health = await import("@/app/api/v1/health/route");
const call = () => health.GET(new Request("http://localhost/api/v1/health"), {});

beforeEach(() => fake.reset());
afterEach(() => vi.unstubAllEnvs());

describe("GET /health", () => {
  it("reports ok when env, database and storage all work", async () => {
    fake.on("event_access", dbOk([]));
    const res = await call();
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data.ok).toBe(true);
    expect(data.checks.database).toBe("ok");
    expect(data.checks.storage).toBe("ok");
    expect(Object.values(data.checks.env).every(Boolean)).toBe(true);
    expect(fake.calls[0]).toEqual({ fn: "event_access", args: { p_member_id: 0, p_event_id: 0 } });
  });

  it("returns only error codes, never messages or secrets", async () => {
    fake.on("event_access", dbError("secret detail here", "PGRST202"));
    fake.setBucketResult({ data: null, error: { message: "Bucket not found", code: "404" } });
    const res = await call();
    expect(res.status).toBe(503);
    const text = await res.text();
    expect(text).not.toContain("secret detail");
    expect(text).not.toContain("test-secret-key");
    const { data } = JSON.parse(text);
    expect(data.checks.database).toEqual({ error: "PGRST202" });
    expect(data.checks.storage).toEqual({ error: "404" });
  });

  it("skips connection checks when Supabase env vars are missing", async () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    const res = await call();
    expect(res.status).toBe(503);
    const { data } = await res.json();
    expect(data.checks.env.SUPABASE_SECRET_KEY).toBe(false);
    expect(data.checks.database).toBe("skipped");
    expect(fake.calls).toHaveLength(0);
  });
});
