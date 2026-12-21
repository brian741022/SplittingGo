import type { Currency } from "./types";

/** 最小單位的整數金額 → 顯示字串，例如 1250 USD → "US$12.50"、1000 TWD → "$1,000" */
export function formatAmount(amount: number, currency: Currency): string {
  return new Intl.NumberFormat("zh-TW", {
    style: "currency",
    currency: currency.code,
    minimumFractionDigits: currency.decimals,
    maximumFractionDigits: currency.decimals,
  }).format(amount / 10 ** currency.decimals);
}

/** 不帶幣別符號的數字，用在輸入框的預設值，例如 1250 USD → "12.50" */
export function toInputValue(amount: number, currency: Currency): string {
  return (amount / 10 ** currency.decimals).toFixed(currency.decimals);
}

/**
 * 使用者輸入的金額 → 最小單位的整數；格式不對或小數位數超過幣別允許時回 null。
 * 用字串運算避免浮點誤差（例如 0.29 * 100）。
 */
export function parseAmount(input: string, currency: Currency): number | null {
  const text = input.trim().replace(/,/g, "");
  const match = /^(\d+)(?:\.(\d*))?$/.exec(text);
  if (!match) return null;
  const whole = match[1] ?? "0";
  const fraction = match[2] ?? "";
  if (fraction.length > currency.decimals) return null;
  const value = Number(whole + fraction.padEnd(currency.decimals, "0"));
  return Number.isSafeInteger(value) ? value : null;
}
