import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake, ok as dbOk } from "./fake-db";
import { authed } from "./helpers";
import { buildCategoryTree } from "@/lib/categories";

vi.mock("@/lib/supabase", async () => {
  const { fake } = await import("./fake-db");
  return { db: () => fake.client };
});

const categories = await import("@/app/api/v1/categories/route");
const currencies = await import("@/app/api/v1/currencies/route");

beforeEach(() => fake.reset());

describe("buildCategoryTree", () => {
  it("nests children and drops orphans of deleted parents", () => {
    expect(
      buildCategoryTree([
        { category_id: 3, name: "登山", parent: 1 },
        { category_id: 1, name: "戶外", parent: null },
        { category_id: 4, name: "孤兒", parent: 2 },
        { category_id: 5, name: "百岳", parent: 3 },
      ]),
    ).toEqual([
      {
        category_id: 1,
        name: "戶外",
        children: [{ category_id: 3, name: "登山", children: [{ category_id: 5, name: "百岳", children: [] }] }],
      },
    ]);
  });
});

describe("GET /categories", () => {
  it("returns the tree of undeleted categories", async () => {
    fake.setTableResult(dbOk([{ category_id: 1, name: "戶外", parent: null }]));
    const res = await categories.GET(await authed(1, "/api/v1/categories"), {});
    expect(res.status).toBe(200);
    expect((await res.json()).data).toEqual([{ category_id: 1, name: "戶外", children: [] }]);
    expect(fake.tableCalls[0]).toMatchObject({ table: "category" });
    expect(fake.tableCalls[0]!.filters).toContainEqual(["eq", "is_delete", false]);
  });
});

describe("GET /currencies", () => {
  it("lists currencies with TWD as default", async () => {
    const { data } = await (await currencies.GET(await authed(1, "/api/v1/currencies"), {})).json();
    expect(data.map((c: { code: string }) => c.code)).toEqual(["TWD", "JPY", "KRW", "USD", "EUR", "HKD", "CNY"]);
    expect(data[0]).toEqual({ code: "TWD", name: "新台幣", decimals: 0, is_default: true });
    expect(data.filter((c: { is_default: boolean }) => c.is_default)).toHaveLength(1);
  });

  it("requires login", async () => {
    expect((await currencies.GET(new Request("http://localhost/api/v1/currencies"), {})).status).toBe(401);
  });
});
