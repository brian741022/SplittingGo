import { describe, expect, it } from "vitest";
import { diffEventPayload, emptyEventForm, eventToForm, toEventPayload, validateEventForm } from "@/web/event-form";
import { flattenCategories, formatDay, formatSchedule } from "@/web/format";
import type { EventItem } from "@/web/types";

const event: EventItem = {
  event_id: 1,
  title: "烤肉",
  content: null,
  start_day: "2026-12-24",
  end_day: "2026-12-24",
  start_time: "18:00",
  end_time: "21:00",
  currency: "TWD",
  category_ids: [2, 1],
  is_published: false,
  is_host: true,
  member_count: 1,
  invite_code: "ABC",
  create_time: "2026-12-21T00:00:00Z",
  update_time: "2026-12-21T00:00:00Z",
};

describe("活動表單檢查", () => {
  it("活動名稱必填、限 100 字", () => {
    expect(validateEventForm(emptyEventForm()).title).toBe("請輸入活動名稱");
    expect(validateEventForm({ ...emptyEventForm(), title: "  " }).title).toBeDefined();
    expect(validateEventForm({ ...emptyEventForm(), title: "字".repeat(101) }).title).toBeDefined();
    expect(validateEventForm({ ...emptyEventForm(), title: "字".repeat(100) })).toEqual({});
  });

  it("有時間就要有日期", () => {
    const errors = validateEventForm({ ...emptyEventForm(), title: "a", start_time: "10:00", end_time: "11:00" });
    expect(errors.start_day).toBeDefined();
    expect(errors.end_day).toBeDefined();
  });

  it("結束不可早於開始，同一天比較時間", () => {
    const base = { ...emptyEventForm(), title: "a", start_day: "2026-12-24", end_day: "2026-12-24" };
    expect(validateEventForm({ ...base, start_time: "18:00", end_time: "17:00" }).end_day).toBe("結束不可早於開始");
    expect(validateEventForm({ ...base, start_time: "18:00", end_time: "18:00" })).toEqual({});
    expect(validateEventForm({ ...base, end_day: "2026-12-23" }).end_day).toBeDefined();
  });

  it("送出時空字串轉成 null、標題去空白", () => {
    expect(toEventPayload({ ...emptyEventForm("USD"), title: " 烤肉 " })).toEqual({
      title: "烤肉",
      content: null,
      start_day: null,
      start_time: null,
      end_day: null,
      end_time: null,
      currency: "USD",
      category_ids: [],
    });
  });

  it("編輯只送有改的欄位，分類順序不同不算改", () => {
    const form = eventToForm(event);
    expect(diffEventPayload(event, { ...form, category_ids: [1, 2] })).toEqual({});
    expect(diffEventPayload(event, { ...form, title: "烤肉趴", end_time: "" })).toEqual({
      title: "烤肉趴",
      end_time: null,
    });
    expect(diffEventPayload(event, { ...form, category_ids: [1] })).toEqual({ category_ids: [1] });
  });
});

describe("日期顯示", () => {
  const today = new Date(2026, 11, 21);

  it("今年不顯示年份，附星期", () => {
    expect(formatDay("2026-12-24", today)).toBe("12/24（四）");
    expect(formatDay("2027-01-01", today)).toBe("2027/1/1（五）");
  });

  it("活動時間範圍", () => {
    expect(formatSchedule(event, today)).toBe("12/24（四） 18:00 – 21:00");
    expect(formatSchedule({ ...event, end_day: "2026-12-25", end_time: null }, today)).toBe(
      "12/24（四） 18:00 – 12/25（五）",
    );
    expect(formatSchedule({ ...event, end_day: null, end_time: null }, today)).toBe("12/24（四） 18:00");
    expect(
      formatSchedule({ start_day: null, start_time: null, end_day: null, end_time: null }, today),
    ).toBeNull();
  });

  it("分類樹攤平", () => {
    const tree = [
      { category_id: 1, name: "旅遊", children: [{ category_id: 3, name: "國外", children: [] }] },
      { category_id: 2, name: "聚餐", children: [] },
    ];
    expect(flattenCategories(tree)).toEqual([
      { category_id: 1, label: "旅遊" },
      { category_id: 3, label: "旅遊 › 國外" },
      { category_id: 2, label: "聚餐" },
    ]);
  });
});
