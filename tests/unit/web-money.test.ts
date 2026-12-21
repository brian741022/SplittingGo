import { describe, expect, it } from "vitest";
import { formatAmount, parseAmount, toInputValue } from "@/web/money";

const TWD = { code: "TWD", name: "新台幣", decimals: 0 };
const USD = { code: "USD", name: "美元", decimals: 2 };
const JPY = { code: "JPY", name: "日圓", decimals: 0 };

describe("金額格式", () => {
  it("顯示時依小數位數換算並加千分位", () => {
    expect(formatAmount(1000, TWD)).toMatch(/1,000$/);
    expect(formatAmount(1000, TWD)).not.toContain(".");
    expect(formatAmount(1250, USD)).toMatch(/12\.50$/);
    expect(formatAmount(123456, JPY)).toMatch(/123,456$/);
  });

  it("輸入框預設值", () => {
    expect(toInputValue(1250, USD)).toBe("12.50");
    expect(toInputValue(300, TWD)).toBe("300");
  });

  it("解析輸入成最小單位整數，沒有浮點誤差", () => {
    expect(parseAmount("1,000", TWD)).toBe(1000);
    expect(parseAmount("12.5", USD)).toBe(1250);
    expect(parseAmount("0.29", USD)).toBe(29);
    expect(parseAmount("12.", USD)).toBe(1200);
    expect(parseAmount(" 7 ", USD)).toBe(700);
  });

  it("不合法的輸入回 null", () => {
    expect(parseAmount("", TWD)).toBeNull();
    expect(parseAmount("abc", TWD)).toBeNull();
    expect(parseAmount("-5", TWD)).toBeNull();
    expect(parseAmount("1.5", TWD)).toBeNull();
    expect(parseAmount("1.234", USD)).toBeNull();
    expect(parseAmount("99999999999999999999", TWD)).toBeNull();
  });
});
