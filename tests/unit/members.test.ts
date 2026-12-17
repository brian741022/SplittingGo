import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake, ok as dbOk, dbError } from "./fake-db";
import { authed, ctx, json } from "./helpers";

vi.mock("@/lib/supabase", async () => {
  const { fake } = await import("./fake-db");
  return { db: () => fake.client };
});

const members = await import("@/app/api/v1/events/[eventId]/members/route");
const memberById = await import("@/app/api/v1/events/[eventId]/members/[memberId]/route");

const host = dbOk([{ is_host: true, is_published: true }]);
const member = dbOk([{ is_host: false, is_published: true }]);
const outsider = dbOk([]);

const memberRow = (id: number, isHost = false) => ({
  member_id: id,
  display_name: `m${id}`,
  picture_url: null,
  is_host: isHost,
  join_time: `2026-12-15T06:15:0${id}.5+00:00`,
});

beforeEach(() => fake.reset());

describe("GET /events/{id}/members", () => {
  it("lists members for any member and paginates by join time", async () => {
    fake.on("event_access", member);
    fake.on("list_event_members", dbOk([memberRow(1, true), memberRow(2), memberRow(3)]));
    const res = await members.GET(await authed(2, "/api/v1/events/5/members?limit=2"), ctx({ eventId: "5" }));
    const body = await res.json();
    expect(body.data).toEqual([
      { member_id: 1, display_name: "m1", picture_url: null, is_host: true, join_time: "2026-12-15T06:15:01Z" },
      { member_id: 2, display_name: "m2", picture_url: null, is_host: false, join_time: "2026-12-15T06:15:02Z" },
    ]);
    expect(body.next_cursor).not.toBeNull();

    fake.on("list_event_members", dbOk([]));
    await members.GET(await authed(2, `/api/v1/events/5/members?cursor=${body.next_cursor}`), ctx({ eventId: "5" }));
    // 游標保留資料庫的原始時間（含微秒），避免漏資料
    expect(fake.calls.at(-1)!.args).toMatchObject({ p_after_time: "2026-12-15T06:15:02.5+00:00", p_after_id: 2 });
  });

  it("returns 404 for outsiders", async () => {
    fake.on("event_access", outsider);
    expect((await members.GET(await authed(9, "/api/v1/events/5/members"), ctx({ eventId: "5" }))).status).toBe(404);
  });
});

describe("PATCH /events/{id}/members/{member_id}", () => {
  const patch = async (actor: number, body: unknown) =>
    memberById.PATCH(
      await authed(actor, "/api/v1/events/5/members/2", { method: "PATCH", body: json(body) }),
      ctx({ eventId: "5", memberId: "2" }),
    );

  it("lets a host promote a member", async () => {
    fake.on("event_access", host);
    fake.on("set_event_host", dbOk(null));
    fake.on("get_event_member", dbOk([memberRow(2, true)]));
    const res = await patch(1, { is_host: true });
    expect(res.status).toBe(200);
    expect((await res.json()).data.is_host).toBe(true);
    expect(fake.calls[1]!.args).toEqual({ p_event_id: 5, p_member_id: 2, p_is_host: true });
  });

  it("enforces host-only and last-host rules", async () => {
    fake.on("event_access", member);
    expect((await patch(2, { is_host: true })).status).toBe(403);
    fake.on("event_access", host);
    fake.on("set_event_host", dbError("LAST_HOST"));
    const res = await patch(1, { is_host: false });
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("LAST_HOST");
    expect((await patch(1, { is_host: "yes" })).status).toBe(400);
  });
});

describe("DELETE /events/{id}/members/{member_id}", () => {
  const del = async (actor: number, target: number) =>
    memberById.DELETE(
      await authed(actor, `/api/v1/events/5/members/${target}`, { method: "DELETE" }),
      ctx({ eventId: "5", memberId: String(target) }),
    );

  it("lets members leave and hosts remove others", async () => {
    fake.on("remove_event_member", dbOk(null));
    fake.on("event_access", member);
    expect((await del(2, 2)).status).toBe(204);
    fake.on("event_access", host);
    expect((await del(1, 3)).status).toBe(204);
  });

  it("forbids members removing others and maps conflicts", async () => {
    fake.on("event_access", member);
    expect((await del(2, 3)).status).toBe(403);
    expect(fake.calls.some((c) => c.fn === "remove_event_member")).toBe(false);

    fake.on("event_access", host);
    fake.on("remove_event_member", dbError("MEMBER_HAS_BILLS"));
    expect((await del(1, 3)).status).toBe(409);
    fake.on("remove_event_member", dbError("NOT_FOUND"));
    expect((await del(1, 99)).status).toBe(404);
  });
});
