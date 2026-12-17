import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake, ok as dbOk } from "./fake-db";
import { authed, ctx } from "./helpers";

vi.mock("@/lib/supabase", async () => {
  const { fake } = await import("./fake-db");
  return { db: () => fake.client };
});

const settlement = await import("@/app/api/v1/events/[eventId]/settlement/route");

beforeEach(() => fake.reset());

describe("GET /events/{id}/settlement", () => {
  it("computes balances and transfers for members", async () => {
    fake.on("event_access", dbOk([{ is_host: false, is_published: true }]));
    fake.on(
      "settlement_data",
      dbOk({
        currency: "TWD",
        member_ids: [1, 2, 3],
        bills: [
          { payer_id: 1, total: 1000, is_equal: true, shares: [1, 2, 3].map((member_id) => ({ member_id, charge: null })) },
          { payer_id: 2, total: 300, is_equal: true, shares: [2, 3].map((member_id) => ({ member_id, charge: null })) },
        ],
      }),
    );
    const res = await settlement.GET(await authed(2, "/api/v1/events/5/settlement"), ctx({ eventId: "5" }));
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data.total).toBe(1300);
    expect(data.transfers).toEqual([
      { from_member_id: 3, to_member_id: 1, amount: 484 },
      { from_member_id: 2, to_member_id: 1, amount: 183 },
    ]);
    expect(fake.calls.at(-1)).toEqual({ fn: "settlement_data", args: { p_event_id: 5 } });
  });

  it("returns 404 to outsiders without loading data", async () => {
    fake.on("event_access", dbOk([]));
    const res = await settlement.GET(await authed(9, "/api/v1/events/5/settlement"), ctx({ eventId: "5" }));
    expect(res.status).toBe(404);
    expect(fake.calls.some((c) => c.fn === "settlement_data")).toBe(false);
  });
});
