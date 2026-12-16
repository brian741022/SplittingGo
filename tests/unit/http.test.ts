import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ApiError, errorResponse, handler, list, noContent } from "@/lib/http";
import { fromDbError } from "@/lib/db-error";

describe("errorResponse", () => {
  it("uses the documented error shape", async () => {
    const res = errorResponse(new ApiError("VALIDATION_ERROR", undefined, { total: "必須是大於 0 的整數" }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: { code: "VALIDATION_ERROR", message: "輸入資料有誤", fields: { total: "必須是大於 0 的整數" } },
    });
  });

  it("omits fields when there are none and maps status codes", async () => {
    const cases: Array<[ConstructorParameters<typeof ApiError>[0], number]> = [
      ["UNAUTHENTICATED", 401],
      ["FORBIDDEN", 403],
      ["NOT_FOUND", 404],
      ["EVENT_NOT_PUBLISHED", 409],
      ["EVENT_ALREADY_PUBLISHED", 409],
      ["EVENT_HAS_BILLS", 409],
      ["MEMBER_HAS_BILLS", 409],
      ["LAST_HOST", 409],
      ["SHARES_MISMATCH", 422],
      ["NOT_EVENT_MEMBER", 422],
      ["INTERNAL_ERROR", 500],
    ];
    for (const [code, status] of cases) {
      const res = errorResponse(new ApiError(code));
      expect(res.status).toBe(status);
      const body = await res.json();
      expect(body.error.code).toBe(code);
      expect(body.error).not.toHaveProperty("fields");
    }
  });

  it("adds WWW-Authenticate on 401", () => {
    expect(errorResponse(new ApiError("UNAUTHENTICATED")).headers.get("www-authenticate")).toBe("Bearer");
  });
});

describe("handler", () => {
  it("turns thrown errors into responses without leaking details", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await handler(async () => {
      throw new Error("relation \"member\" does not exist");
    })(new Request("http://x"), {});
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("relation");
    spy.mockRestore();
  });

  it("maps zod errors to field errors", async () => {
    const res = await handler(async () => {
      z.object({ title: z.string() }).parse({});
      return noContent();
    })(new Request("http://x"), {});
    expect(res.status).toBe(400);
    expect((await res.json()).error.fields).toHaveProperty("title");
  });
});

describe("list / noContent", () => {
  it("formats lists and 204", async () => {
    expect(await list([], null).json()).toEqual({ data: [], next_cursor: null });
    const res = noContent();
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
  });
});

describe("fromDbError", () => {
  it("maps function error codes", () => {
    expect(fromDbError({ code: "P0001", message: "LAST_HOST" }).code).toBe("LAST_HOST");
    expect(fromDbError({ code: "P0001", message: "SHARES_MISMATCH" }).status).toBe(422);
    const v = fromDbError({ code: "P0001", message: "VALIDATION_ERROR", details: "category_ids" });
    expect(v.fields).toEqual({ category_ids: "內容不正確" });
  });

  it("maps constraint violations to validation errors", () => {
    expect(fromDbError({ code: "23514", message: "violates check" }).code).toBe("VALIDATION_ERROR");
    expect(fromDbError({ code: "22007", message: "invalid date" }).code).toBe("VALIDATION_ERROR");
  });

  it("supports overrides and hides unknown errors", () => {
    expect(fromDbError({ code: "23503", message: "fk" }, { "23503": "MEMBER_HAS_BILLS" }).code).toBe("MEMBER_HAS_BILLS");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const e = fromDbError({ code: "P0001", message: "something else" });
    expect(e.code).toBe("INTERNAL_ERROR");
    expect(e.message).not.toContain("something");
    spy.mockRestore();
  });
});
