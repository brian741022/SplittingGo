import { describe, expect, it } from "vitest";
import { billToForm, buildBillPayload, customSummary, emptyBillForm, equalPreview } from "@/web/bill-form";
import type { Bill } from "@/web/types";

const TWD = { code: "TWD", name: "新台幣", decimals: 0 };
const USD = { code: "USD", name: "美元", decimals: 2 };

describe("帳單表單", () => {
  it("均分：轉成 API 格式", () => {
    const values = { ...emptyBillForm(1, [1, 2, 3]), title: " 午餐 ", total: "1,000" };
    expect(buildBillPayload(values, TWD, null)).toEqual({
      errors: {},
      payload: {
        title: "午餐",
        payer_id: 1,
        total: 1000,
        content: null,
        image_path: null,
        split: { mode: "equal", member_ids: [1, 2, 3] },
      },
    });
    expect(equalPreview(values, TWD)).toMatch(/333$/);
  });

  it("必填與金額檢查", () => {
    const { errors, payload } = buildBillPayload({ ...emptyBillForm(1, []), total: "0" }, TWD, null);
    expect(payload).toBeNull();
    expect(errors).toMatchObject({ title: "請輸入帳單名稱", total: "金額必須大於 0", split: "至少要選一位分攤者" });
    expect(buildBillPayload({ ...emptyBillForm(1, [1]), title: "a", total: "1.5" }, TWD, null).errors.total).toBe(
      "金額請輸入整數",
    );
    expect(buildBillPayload({ ...emptyBillForm(1, [1]), title: "a", total: "1.555" }, USD, null).errors.total).toContain(
      "2 位小數",
    );
  });

  it("自訂：合計要等於總額，0 或空白的人不分攤", () => {
    const base = { ...emptyBillForm(1, []), title: "車資", total: "12.50", mode: "custom" as const };
    const short = { ...base, charges: { 1: "5", 2: "7" } };
    expect(customSummary(short, USD)).toEqual({ sum: 1200, total: 1250, diff: 50, invalid: false });
    expect(buildBillPayload(short, USD, null).errors.split).toMatch(/^分攤合計還差 .*0\.50$/);

    const ok = { ...base, charges: { 1: "5.25", 2: "7.25", 3: "0", 4: "" } };
    expect(buildBillPayload(ok, USD, "events/1/x.jpg").payload).toMatchObject({
      total: 1250,
      image_path: "events/1/x.jpg",
      split: { mode: "custom", shares: [{ member_id: 1, charge: 525 }, { member_id: 2, charge: 725 }] },
    });

    expect(buildBillPayload({ ...base, charges: { 1: "abc" } }, USD, null).errors.split).toBe("有分攤金額格式不正確");
  });

  it("編輯時帶回原本的值", () => {
    const bill: Bill = {
      bill_id: 1,
      event_id: 2,
      title: "住宿",
      payer_id: 3,
      currency: "USD",
      total: 1250,
      content: null,
      image_path: null,
      image_url: null,
      split_mode: "custom",
      shares: [
        { member_id: 3, charge: 1000 },
        { member_id: 4, charge: 250 },
      ],
      created_by: 3,
      create_time: "",
      update_time: null,
    };
    const form = billToForm(bill, USD);
    expect(form).toMatchObject({ total: "12.50", mode: "custom", charges: { 3: "10.00", 4: "2.50" } });
    expect(buildBillPayload(form, USD, null).payload?.split).toEqual({
      mode: "custom",
      shares: [
        { member_id: 3, charge: 1000 },
        { member_id: 4, charge: 250 },
      ],
    });
  });
});
