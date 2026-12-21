import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake, ok as dbOk, dbError } from "./fake-db";
import { authed, ctx, json } from "./helpers";

vi.mock("@/lib/supabase", async () => {
  const { fake } = await import("./fake-db");
  return { db: () => fake.client };
});

const eventBills = await import("@/app/api/v1/events/[eventId]/bills/route");
const billById = await import("@/app/api/v1/bills/[billId]/route");
const billImages = await import("@/app/api/v1/events/[eventId]/bill-images/route");

const IMG = "events/5/0b7a5c1e-1111-4222-8333-944455556666.jpg";
const member = dbOk([{ is_host: false, is_published: true }]);
const outsider = dbOk([]);

const billRow = (overrides: Record<string, unknown> = {}) => ({
  bill_id: 10,
  event_id: 5,
  title: "午餐",
  payer_id: 1,
  currency: "TWD",
  total: 1000,
  content: "山腳餐廳",
  image_path: null,
  is_equal: true,
  shares: [
    { member_id: 1, charge: null },
    { member_id: 2, charge: null },
    { member_id: 3, charge: null },
  ],
  created_by: 1,
  create_time: "2027-01-09T05:00:00.5+00:00",
  update_time: "2027-01-09T05:00:00.5+00:00",
  ...overrides,
});

const equalBody = { title: "午餐", payer_id: 1, total: 1000, content: "山腳餐廳", split: { mode: "equal", member_ids: [1, 2, 3] } };
const customBody = {
  title: "車資",
  payer_id: 2,
  total: 1000,
  split: { mode: "custom", shares: [{ member_id: 1, charge: 500 }, { member_id: 2, charge: 300 }, { member_id: 3, charge: 200 }] },
};

const postBill = async (body: unknown, actor = 1) =>
  eventBills.POST(await authed(actor, "/api/v1/events/5/bills", { method: "POST", body: json(body) }), ctx({ eventId: "5" }));

beforeEach(() => fake.reset());

describe("POST /events/{id}/bills", () => {
  it("creates an equal split bill in the documented shape", async () => {
    fake.on("event_access", member);
    fake.on("save_bill", dbOk(10));
    fake.on("get_bill", dbOk([billRow()]));
    const res = await postBill(equalBody);
    expect(res.status).toBe(201);
    expect((await res.json()).data).toEqual({
      bill_id: 10,
      event_id: 5,
      title: "午餐",
      payer_id: 1,
      currency: "TWD",
      total: 1000,
      content: "山腳餐廳",
      image_path: null,
      image_url: null,
      split_mode: "equal",
      shares: [
        { member_id: 1, charge: null },
        { member_id: 2, charge: null },
        { member_id: 3, charge: null },
      ],
      created_by: 1,
      create_time: "2027-01-09T05:00:00Z",
      update_time: null,
    });
    expect(fake.calls.find((c) => c.fn === "save_bill")!.args).toMatchObject({
      p_actor_id: 1,
      p_event_id: 5,
      p_bill_id: null,
      p_is_equal: true,
      p_split: [{ member_id: 1 }, { member_id: 2 }, { member_id: 3 }],
      p_image_path: null,
    });
  });

  it("passes custom charges and rejects mismatched totals with 422", async () => {
    fake.on("event_access", member);
    fake.on("save_bill", dbOk(11));
    fake.on("get_bill", dbOk([billRow({ is_equal: false })]));
    expect((await postBill(customBody)).status).toBe(201);
    expect(fake.calls.find((c) => c.fn === "save_bill")!.args.p_split).toEqual(customBody.split.shares);

    fake.calls.length = 0;
    const mismatch = { ...customBody, total: 999 };
    const res = await postBill(mismatch);
    expect(res.status).toBe(422);
    expect((await res.json()).error.code).toBe("SHARES_MISMATCH");
    expect(fake.calls.some((c) => c.fn === "save_bill")).toBe(false);
  });

  it("validates the body", async () => {
    fake.on("event_access", member);
    const cases: Array<[unknown, string]> = [
      [{ ...equalBody, total: 0 }, "total"],
      [{ ...equalBody, total: 10.5 }, "total"],
      [{ ...equalBody, title: "" }, "title"],
      [{ ...equalBody, split: { mode: "equal", member_ids: [] } }, "split.member_ids"],
      [{ ...equalBody, split: { mode: "equal", member_ids: [1, 1] } }, "split.member_ids"],
      [{ ...equalBody, split: { mode: "half" } }, "split.mode"],
      [{ ...customBody, split: { mode: "custom", shares: [{ member_id: 1, charge: -1 }] } }, "split.shares.0.charge"],
      [{ ...equalBody, currency: "JPY" }, "_"],
      [{ ...equalBody, image_path: "https://evil.example/x.jpg" }, "image_path"],
    ];
    for (const [body, field] of cases) {
      const res = await postBill(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(Object.keys((await res.json()).error.fields ?? { _: 1 }), JSON.stringify(body)).toContain(field);
    }
  });

  it("maps database rules", async () => {
    fake.on("event_access", member);
    for (const [code, status] of [["NOT_EVENT_MEMBER", 422], ["EVENT_NOT_PUBLISHED", 409], ["SHARES_MISMATCH", 422]] as const) {
      fake.on("save_bill", dbError(code));
      const res = await postBill(equalBody);
      expect(res.status, code).toBe(status);
      expect((await res.json()).error.code).toBe(code);
    }
  });

  it("returns 404 to outsiders", async () => {
    fake.on("event_access", outsider);
    expect((await postBill(equalBody, 9)).status).toBe(404);
  });

  it("checks that the image was uploaded to this event", async () => {
    fake.on("event_access", member);
    fake.on("save_bill", dbOk(10));
    fake.on("get_bill", dbOk([billRow({ image_path: IMG })]));

    const notUploaded = await postBill({ ...equalBody, image_path: IMG });
    expect(notUploaded.status).toBe(400);
    expect((await notUploaded.json()).error.fields).toEqual({ image_path: "圖片尚未上傳" });

    const otherEvent = IMG.replace("events/5/", "events/6/");
    fake.uploaded.add(otherEvent);
    const wrong = await postBill({ ...equalBody, image_path: otherEvent });
    expect((await wrong.json()).error.fields).toEqual({ image_path: "圖片不屬於這個活動" });

    fake.uploaded.add(IMG);
    const res = await postBill({ ...equalBody, image_path: IMG });
    expect(res.status).toBe(201);
    const data = (await res.json()).data;
    expect(data.image_url).toBe(`https://storage.test/sign/${IMG}`);
    expect(data.image_path).toBe(IMG);
  });
});

describe("GET /events/{id}/bills", () => {
  it("lists with filters, cursor and signed image urls", async () => {
    fake.on("event_access", member);
    fake.on("list_bills", dbOk([billRow({ bill_id: 12, image_path: IMG }), billRow({ bill_id: 11 }), billRow({ bill_id: 10 })]));
    const res = await eventBills.GET(await authed(2, "/api/v1/events/5/bills?limit=2&payer_id=1&member_id=2"), ctx({ eventId: "5" }));
    const body = await res.json();
    expect(body.data.map((b: { bill_id: number }) => b.bill_id)).toEqual([12, 11]);
    expect(body.data[0].image_url).toContain(IMG);
    expect(body.next_cursor).not.toBeNull();
    expect(fake.calls.at(-1)!.args).toEqual({ p_event_id: 5, p_limit: 3, p_payer_id: 1, p_share_member_id: 2, p_after_id: null });
    expect(fake.storageCalls.filter((c) => c.op === "createSignedUrls")).toHaveLength(1);

    await eventBills.GET(await authed(2, `/api/v1/events/5/bills?cursor=${body.next_cursor}`), ctx({ eventId: "5" }));
    expect(fake.calls.at(-1)!.args.p_after_id).toBe(11);
  });
});

describe("GET/PUT/DELETE /bills/{id}", () => {
  const put = async (actor: number, body: unknown) =>
    billById.PUT(await authed(actor, "/api/v1/bills/10", { method: "PUT", body: json(body) }), ctx({ billId: "10" }));
  const del = async (actor: number) =>
    billById.DELETE(await authed(actor, "/api/v1/bills/10", { method: "DELETE" }), ctx({ billId: "10" }));

  it("returns 404 when the caller cannot see the bill", async () => {
    fake.on("get_bill", dbOk([]));
    expect((await billById.GET(await authed(9, "/api/v1/bills/10"), ctx({ billId: "10" }))).status).toBe(404);
    expect((await put(9, equalBody)).status).toBe(404);
    expect((await del(9)).status).toBe(404);
  });

  it("allows only the creator to update or delete, even over hosts", async () => {
    fake.on("get_bill", dbOk([billRow({ created_by: 1 })]));
    expect((await put(2, equalBody)).status).toBe(403);
    expect((await del(2)).status).toBe(403);
    expect(fake.calls.some((c) => c.fn === "save_bill" || c.fn === "delete_bill")).toBe(false);
  });

  it("updates in place, keeps the event, and removes a replaced image", async () => {
    fake.on("get_bill", dbOk([billRow({ image_path: IMG, update_time: "2027-01-10T00:00:00+00:00" })]));
    fake.on("save_bill", dbOk(10));
    const res = await put(1, { ...customBody, image_path: null });
    expect(res.status).toBe(200);
    expect((await res.json()).data.update_time).toBe("2027-01-10T00:00:00Z");
    expect(fake.calls.find((c) => c.fn === "save_bill")!.args).toMatchObject({ p_event_id: 5, p_bill_id: 10, p_is_equal: false });
    expect(fake.storageCalls.find((c) => c.op === "remove")!.args).toEqual([[IMG]]);
  });

  it("keeps the image when it is unchanged", async () => {
    fake.uploaded.add(IMG);
    fake.on("get_bill", dbOk([billRow({ image_path: IMG })]));
    fake.on("save_bill", dbOk(10));
    expect((await put(1, { ...equalBody, image_path: IMG })).status).toBe(200);
    expect(fake.storageCalls.some((c) => c.op === "remove")).toBe(false);
  });

  it("deletes the bill and its image", async () => {
    fake.on("get_bill", dbOk([billRow({ image_path: IMG })]));
    fake.on("delete_bill", dbOk(null));
    expect((await del(1)).status).toBe(204);
    expect(fake.storageCalls.find((c) => c.op === "remove")!.args).toEqual([[IMG]]);
  });
});

describe("POST /events/{id}/bill-images", () => {
  const request = async (body: unknown) =>
    billImages.POST(await authed(1, "/api/v1/events/5/bill-images", { method: "POST", body: json(body) }), ctx({ eventId: "5" }));

  it("returns a signed upload url under the event's folder", async () => {
    fake.on("event_access", member);
    const res = await request({ content_type: "image/webp" });
    const { data } = await res.json();
    expect(data.image_path).toMatch(/^events\/5\/[0-9a-f-]{36}\.webp$/);
    expect(data.upload_url).toContain(data.image_path);
    expect(data.token).toBe("t");
  });

  it("rejects other types and unpublished events", async () => {
    fake.on("event_access", member);
    expect((await request({ content_type: "image/gif" })).status).toBe(400);
    fake.on("event_access", dbOk([{ is_host: true, is_published: false }]));
    expect((await request({ content_type: "image/png" })).status).toBe(409);
  });
});
