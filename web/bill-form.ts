import { formatAmount, parseAmount, toInputValue } from "./money";
import type { Bill, Currency } from "./types";

export type SplitMode = "equal" | "custom";

/** 帳單表單的值；金額用字串保存使用者輸入 */
export interface BillFormValues {
  title: string;
  total: string;
  payer_id: number;
  content: string;
  mode: SplitMode;
  /** 均分的分攤者 */
  member_ids: number[];
  /** 自訂金額：member_id → 輸入字串，空字串代表不分攤 */
  charges: Record<number, string>;
}

export interface BillPayload {
  title: string;
  payer_id: number;
  total: number;
  content: string | null;
  image_path: string | null;
  split: { mode: "equal"; member_ids: number[] } | { mode: "custom"; shares: { member_id: number; charge: number }[] };
}

export function emptyBillForm(payerId: number, memberIds: number[]): BillFormValues {
  return { title: "", total: "", payer_id: payerId, content: "", mode: "equal", member_ids: memberIds, charges: {} };
}

export function billToForm(bill: Bill, currency: Currency): BillFormValues {
  const charges: Record<number, string> = {};
  if (bill.split_mode === "custom") {
    for (const s of bill.shares) charges[s.member_id] = toInputValue(s.charge ?? 0, currency);
  }
  return {
    title: bill.title,
    total: toInputValue(bill.total, currency),
    payer_id: bill.payer_id,
    content: bill.content ?? "",
    mode: bill.split_mode,
    member_ids: bill.shares.map((s) => s.member_id),
    charges,
  };
}

/** 自訂分攤的合計與差額（最小單位）；有無效輸入時 invalid 為 true */
export function customSummary(values: BillFormValues, currency: Currency) {
  let sum = 0;
  let invalid = false;
  for (const raw of Object.values(values.charges)) {
    if (!raw.trim()) continue;
    const v = parseAmount(raw, currency);
    if (v === null) invalid = true;
    else sum += v;
  }
  const total = parseAmount(values.total, currency);
  return { sum, total, diff: total === null ? null : total - sum, invalid };
}

/** 均分時每人約多少（只供顯示，實際以結算為準） */
export function equalPreview(values: BillFormValues, currency: Currency): string | null {
  const total = parseAmount(values.total, currency);
  const n = values.member_ids.length;
  if (total === null || total <= 0 || n === 0) return null;
  return formatAmount(Math.round(total / n), currency);
}

/** 檢查並轉成 API 格式；有錯誤時 payload 為 null */
export function buildBillPayload(
  values: BillFormValues,
  currency: Currency,
  imagePath: string | null,
): { errors: Record<string, string>; payload: BillPayload | null } {
  const errors: Record<string, string> = {};
  const title = values.title.trim();
  if (!title) errors.title = "請輸入帳單名稱";
  else if (Array.from(title).length > 100) errors.title = "帳單名稱最多 100 字";
  if (values.content.length > 2000) errors.content = "說明最多 2000 字";

  const total = parseAmount(values.total, currency);
  if (!values.total.trim()) errors.total = "請輸入金額";
  else if (total === null) errors.total = currency.decimals ? `金額格式不正確，最多 ${currency.decimals} 位小數` : "金額請輸入整數";
  else if (total <= 0) errors.total = "金額必須大於 0";

  let split: BillPayload["split"] | null = null;
  if (values.mode === "equal") {
    if (values.member_ids.length === 0) errors.split = "至少要選一位分攤者";
    else split = { mode: "equal", member_ids: values.member_ids };
  } else {
    const shares: { member_id: number; charge: number }[] = [];
    let bad = false;
    for (const [id, raw] of Object.entries(values.charges)) {
      if (!raw.trim()) continue;
      const charge = parseAmount(raw, currency);
      if (charge === null) bad = true;
      else if (charge > 0) shares.push({ member_id: Number(id), charge });
    }
    const sum = shares.reduce((a, s) => a + s.charge, 0);
    if (bad) errors.split = "有分攤金額格式不正確";
    else if (shares.length === 0) errors.split = "至少要有一位分攤者";
    else if (total !== null && sum !== total) {
      const diff = total - sum;
      errors.split = `分攤合計${diff > 0 ? "還差" : "多了"} ${formatAmount(Math.abs(diff), currency)}`;
    } else split = { mode: "custom", shares };
  }

  if (Object.keys(errors).length > 0 || total === null || split === null) return { errors, payload: null };
  return {
    errors,
    payload: {
      title,
      payer_id: values.payer_id,
      total,
      content: values.content.trim() ? values.content : null,
      image_path: imagePath,
      split,
    },
  };
}
