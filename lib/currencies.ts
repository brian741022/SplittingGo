/**
 * 可選幣別。新增幣別只要改這裡，不需修改資料表。
 * decimals 是最小單位的小數位數：金額 1250、decimals 2 代表 12.50。
 * 新台幣依日常習慣以元為最小單位。
 */
export const CURRENCIES = [
  { code: "TWD", name: "新台幣", decimals: 0 },
  { code: "JPY", name: "日圓", decimals: 0 },
  { code: "KRW", name: "韓元", decimals: 0 },
  { code: "USD", name: "美元", decimals: 2 },
  { code: "EUR", name: "歐元", decimals: 2 },
  { code: "HKD", name: "港幣", decimals: 2 },
  { code: "CNY", name: "人民幣", decimals: 2 },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]["code"];

export const CURRENCY_CODES = CURRENCIES.map((c) => c.code) as [CurrencyCode, ...CurrencyCode[]];

export const DEFAULT_CURRENCY: CurrencyCode = "TWD";
