import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake, ok as dbOk, dbError } from "./fake-db";
import { authed, ctx, json } from "./helpers";

vi.mock("@/lib/supabase", async () => {
  const { fake } = await import("./fake-db");
  return { db: () => fake.client };
});

const events = await import("@/app/api/v1/events/route");
const eventById = await import("@/app/api/v1/events/[eventId]/route");
const inviteCode = await import("@/app/api/v1/events/[eventId]/invite-code/route");
const join = await import("@/app/api/v1/events/join/route");
const { decodeCursor, encodeCursor } = await import("@/lib/pagination");

const row = (overrides: Record<string, unknown> = {}) => ({
  event_id: 5,
  title: "陽明山健行",
  content: "早上集合",
  start_day: "2027-01-09",
  end_day: "2027-01-09",
  start_time: "08:00:00",
  end_time: "16:00:00",
  currency: "TWD",
  category_ids: [3],
  is_published: false,
  is_host: true,
  member_count: 1,
  invite_code: "K7P2M9XQ4T",
  create_time: "2026-12-15T06:15:00.123456+00:00",
  update_time: "2026-12-15T06:15:00+00:00",
  ...overrides,
});

const host = dbOk([{ is_host: true, is_published: true }]);
const member = dbOk([{ is_host: false, is_published: true }]);
const outsider = dbOk([]);

beforeEach(() => fake.reset());

describe("POST /events", () => {
  it("creates an unpublished event and returns 201 with the host view", async () => {
    fake.on("create_event", dbOk(5));
    fake.on("get_event", dbOk([row()]));
    const res = await events.POST(
      await authed(1, "/api/v1/events", {
        method: "POST",
        body: json({ title: " 陽明山健行 ", start_day: "2027-01-09", end_day: "2027-01-09", start_time: "08:00", end_time: "16:00", category_ids: [3] }),
      }),
      {},
    );
    expect(res.status).toBe(201);
    const { data } = await res.json();
    expect(data).toMatchObject({ event_id: 5, start_time: "08:00", end_time: "16:00", invite_code: "K7P2M9XQ4T", is_host: true });
    expect(data.create_time).toBe("2026-12-15T06:15:00Z");

    const args = fake.calls[0]!.args;
    expect(args).toMatchObject({ p_member_id: 1, p_title: "陽明山健行", p_currency: null, p_category_ids: [3] });
    expect(args.p_invite_code).toMatch(/^[A-Z2-9]{10}$/);
  });

  it("validates title, schedule, currency and unknown fields", async () => {
    const cases: Array<[unknown, string]> = [
      [{}, "title"],
      [{ title: "   " }, "title"],
      [{ title: "x", start_day: "2027-01-10", end_day: "2027-01-09" }, "end_day"],
      [{ title: "x", start_day: "2027-01-09", end_day: "2027-01-09", start_time: "10:00", end_time: "09:00" }, "end_day"],
      [{ title: "x", start_time: "10:00" }, "start_day"],
      [{ title: "x", currency: "BTC" }, "currency"],
      [{ title: "x", start_day: "2027-02-30" }, "start_day"],
      [{ title: "x", is_published: true }, "_"],
    ];
    for (const [body, field] of cases) {
      const res = await events.POST(await authed(1, "/api/v1/events", { method: "POST", body: json(body) }), {});
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(Object.keys((await res.json()).error.fields ?? { _: 1 }), JSON.stringify(body)).toContain(field);
    }
    expect(fake.calls).toHaveLength(0);
  });

  it("retries when the invite code collides", async () => {
    let attempt = 0;
    fake.on("create_event", () =>
      ++attempt === 1 ? dbError('duplicate key value violates unique constraint "event_invite_code_key"', "23505") : dbOk(5),
    );
    fake.on("get_event", dbOk([row()]));
    const res = await events.POST(await authed(1, "/api/v1/events", { method: "POST", body: json({ title: "x" }) }), {});
    expect(res.status).toBe(201);
    expect(attempt).toBe(2);
  });

  it("requires login", async () => {
    const res = await events.POST(new Request("http://localhost/api/v1/events", { method: "POST", body: "{}" }), {});
    expect(res.status).toBe(401);
  });
});

describe("GET /events", () => {
  it("paginates with an opaque cursor and passes filters", async () => {
    fake.on("list_events", dbOk([row({ event_id: 9 }), row({ event_id: 8, start_day: null }), row({ event_id: 7 })]));
    const res = await events.GET(await authed(1, "/api/v1/events?limit=2&category_id=3&is_published=true"), {});
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.map((e: { event_id: number }) => e.event_id)).toEqual([9, 8]);
    expect(fake.calls[0]!.args).toMatchObject({ p_limit: 3, p_category_id: 3, p_is_published: true, p_after_id: null });

    const { z } = await import("zod");
    expect(decodeCursor(body.next_cursor, z.object({ d: z.string().nullable(), id: z.number() }))).toEqual({ d: null, id: 8 });

    fake.calls.length = 0;
    fake.on("list_events", dbOk([]));
    const next = await events.GET(await authed(1, `/api/v1/events?cursor=${body.next_cursor}`), {});
    expect(await next.json()).toEqual({ data: [], next_cursor: null });
    expect(fake.calls[0]!.args).toMatchObject({ p_after_day: null, p_after_id: 8, p_limit: 21 });
  });

  it("hides invite codes from non-hosts", async () => {
    fake.on("list_events", dbOk([row({ is_host: false, invite_code: null })]));
    const { data } = await (await events.GET(await authed(2, "/api/v1/events"), {})).json();
    expect(data[0]).not.toHaveProperty("invite_code");
  });

  it("rejects bad filters and cursors", async () => {
    for (const qs of ["is_published=yes", "category_id=abc", "limit=500", `cursor=${encodeCursor({ d: "x", id: 1 })}`]) {
      const res = await events.GET(await authed(1, `/api/v1/events?${qs}`), {});
      expect(res.status, qs).toBe(400);
    }
  });
});

describe("GET /events/{id}", () => {
  it("returns 404 for outsiders and malformed ids", async () => {
    fake.on("get_event", dbOk([]));
    expect((await eventById.GET(await authed(3, "/api/v1/events/5"), ctx({ eventId: "5" }))).status).toBe(404);
    expect((await eventById.GET(await authed(3, "/api/v1/events/x"), ctx({ eventId: "x" }))).status).toBe(404);
  });
});

describe("PATCH /events/{id}", () => {
  it("lets the host publish and sends only the given fields", async () => {
    fake.on("event_access", host);
    fake.on("update_event", dbOk(null));
    fake.on("get_event", dbOk([row({ is_published: true })]));
    const res = await eventById.PATCH(
      await authed(1, "/api/v1/events/5", { method: "PATCH", body: json({ is_published: true, content: null }) }),
      ctx({ eventId: "5" }),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).data.is_published).toBe(true);
    expect(fake.calls[1]).toEqual({
      fn: "update_event",
      args: { p_event_id: 5, p_fields: { is_published: true, content: null }, p_category_ids: null },
    });
  });

  it("returns 403 for members, 404 for outsiders", async () => {
    fake.on("event_access", member);
    const body = { method: "PATCH", body: json({ title: "x" }) };
    expect((await eventById.PATCH(await authed(2, "/api/v1/events/5", body), ctx({ eventId: "5" }))).status).toBe(403);
    fake.on("event_access", outsider);
    expect((await eventById.PATCH(await authed(3, "/api/v1/events/5", body), ctx({ eventId: "5" }))).status).toBe(404);
  });

  it("maps database rules to documented errors", async () => {
    fake.on("event_access", host);
    const cases: Array<[unknown, ReturnType<typeof dbError>, number, string]> = [
      [{ is_published: false }, dbError("EVENT_ALREADY_PUBLISHED"), 409, "EVENT_ALREADY_PUBLISHED"],
      [{ currency: "JPY" }, dbError("EVENT_HAS_BILLS"), 409, "EVENT_HAS_BILLS"],
      [{ end_day: "2000-01-01" }, dbError('new row violates check constraint "event_end_after_start"', "23514"), 400, "VALIDATION_ERROR"],
      [{ category_ids: [99] }, dbError("VALIDATION_ERROR", "P0001", "category_ids"), 400, "VALIDATION_ERROR"],
    ];
    for (const [body, result, status, code] of cases) {
      fake.on("update_event", result);
      const res = await eventById.PATCH(
        await authed(1, "/api/v1/events/5", { method: "PATCH", body: json(body) }),
        ctx({ eventId: "5" }),
      );
      expect(res.status, JSON.stringify(body)).toBe(status);
      expect((await res.json()).error.code).toBe(code);
    }
  });

  it("rejects an empty patch", async () => {
    fake.on("event_access", host);
    const res = await eventById.PATCH(await authed(1, "/api/v1/events/5", { method: "PATCH", body: "{}" }), ctx({ eventId: "5" }));
    expect(res.status).toBe(400);
  });
});

describe("DELETE /events/{id}", () => {
  it("returns 204, or 409 when bills exist", async () => {
    fake.on("event_access", host);
    fake.on("delete_event", dbOk(null));
    expect((await eventById.DELETE(await authed(1, "/api/v1/events/5", { method: "DELETE" }), ctx({ eventId: "5" }))).status).toBe(204);
    fake.on("delete_event", dbError("EVENT_HAS_BILLS"));
    const res = await eventById.DELETE(await authed(1, "/api/v1/events/5", { method: "DELETE" }), ctx({ eventId: "5" }));
    expect(res.status).toBe(409);
  });
});

describe("POST /events/{id}/invite-code", () => {
  it("rotates the code for hosts only", async () => {
    fake.on("event_access", host);
    fake.setTableResult(dbOk({ invite_code: "NEWCODE234" }));
    const res = await inviteCode.POST(await authed(1, "/api/v1/events/5/invite-code", { method: "POST" }), ctx({ eventId: "5" }));
    expect(await res.json()).toEqual({ data: { invite_code: "NEWCODE234" } });
    expect(fake.tableCalls[0]).toMatchObject({ table: "event", op: "update" });

    fake.on("event_access", member);
    const denied = await inviteCode.POST(await authed(2, "/api/v1/events/5/invite-code", { method: "POST" }), ctx({ eventId: "5" }));
    expect(denied.status).toBe(403);
  });
});

describe("POST /events/join", () => {
  it("joins and returns the event", async () => {
    fake.on("join_event", dbOk(5));
    fake.on("get_event", dbOk([row({ is_host: false, invite_code: null, is_published: true })]));
    const res = await join.POST(await authed(2, "/api/v1/events/join", { method: "POST", body: json({ invite_code: "k7p2m9xq4t" }) }), {});
    expect(res.status).toBe(200);
    expect(fake.calls[0]!.args).toEqual({ p_member_id: 2, p_invite_code: "k7p2m9xq4t" });
  });

  it("maps unknown and unpublished codes", async () => {
    fake.on("join_event", dbError("NOT_FOUND"));
    expect((await join.POST(await authed(2, "/x", { method: "POST", body: json({ invite_code: "NOPE" }) }), {})).status).toBe(404);
    fake.on("join_event", dbError("EVENT_NOT_PUBLISHED"));
    expect((await join.POST(await authed(2, "/x", { method: "POST", body: json({ invite_code: "DRAFT" }) }), {})).status).toBe(409);
    expect((await join.POST(await authed(2, "/x", { method: "POST", body: json({}) }), {})).status).toBe(400);
  });
});
