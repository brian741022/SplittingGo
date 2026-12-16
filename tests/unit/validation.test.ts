import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ApiError } from "@/lib/http";
import { date, pagination, parseBody, parseId, parseQuery, time, trimmedText } from "@/lib/validation";
import { decodeCursor, encodeCursor, paginate } from "@/lib/pagination";

const post = (body: string) => new Request("http://x", { method: "POST", body });

describe("field schemas", () => {
  it("validates real dates", () => {
    expect(date.safeParse("2026-12-16").success).toBe(true);
    expect(date.safeParse("2028-02-29").success).toBe(true);
    expect(date.safeParse("2026-02-30").success).toBe(false);
    expect(date.safeParse("2026-1-5").success).toBe(false);
  });

  it("validates HH:mm", () => {
    expect(time.safeParse("00:00").success).toBe(true);
    expect(time.safeParse("23:59").success).toBe(true);
    expect(time.safeParse("24:00").success).toBe(false);
    expect(time.safeParse("8:00").success).toBe(false);
  });

  it("trims text", () => {
    expect(trimmedText(5).parse("  ab ")).toBe("ab");
    expect(trimmedText(5).safeParse("   ").success).toBe(false);
    expect(trimmedText(5).safeParse("123456").success).toBe(false);
  });
});

describe("parseBody", () => {
  const schema = z.object({ total: z.number().int().positive("必須是大於 0 的整數") });

  it("rejects non-JSON", async () => {
    await expect(parseBody(post("not json"), schema)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("returns field errors", async () => {
    const error = await parseBody(post('{"total":0}'), schema).catch((e: ApiError) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).fields).toEqual({ total: "必須是大於 0 的整數" });
  });

  it("returns parsed data", async () => {
    await expect(parseBody(post('{"total":5}'), schema)).resolves.toEqual({ total: 5 });
  });
});

describe("parseQuery / pagination", () => {
  const schema = z.object(pagination);

  it("defaults and bounds limit", () => {
    expect(parseQuery(new Request("http://x/a"), schema)).toEqual({ limit: 20 });
    expect(parseQuery(new Request("http://x/a?limit=100"), schema).limit).toBe(100);
    expect(() => parseQuery(new Request("http://x/a?limit=101"), schema)).toThrow(ApiError);
    expect(() => parseQuery(new Request("http://x/a?limit=0"), schema)).toThrow(ApiError);
  });

  it("round-trips cursors and rejects garbage", () => {
    const cursorSchema = z.object({ id: z.number() });
    expect(decodeCursor(encodeCursor({ id: 7 }), cursorSchema)).toEqual({ id: 7 });
    expect(decodeCursor(undefined, cursorSchema)).toBeUndefined();
    expect(() => decodeCursor("!!!", cursorSchema)).toThrow(ApiError);
    expect(() => decodeCursor(encodeCursor({ id: "x" }), cursorSchema)).toThrow(ApiError);
  });

  it("paginates with one extra row", () => {
    const rows = [{ id: 3 }, { id: 2 }, { id: 1 }];
    const page = paginate(rows, 2, (r) => ({ id: r.id }));
    expect(page.data).toEqual([{ id: 3 }, { id: 2 }]);
    expect(page.nextCursor).toBe(encodeCursor({ id: 2 }));
    expect(paginate(rows, 3, (r) => ({ id: r.id })).nextCursor).toBeNull();
  });
});

describe("parseId", () => {
  it("accepts positive integers only", () => {
    expect(parseId("42")).toBe(42);
    for (const bad of [undefined, "0", "-1", "1.5", "abc", "01", "99999999999999999"]) {
      expect(() => parseId(bad)).toThrow(ApiError);
    }
  });
});
