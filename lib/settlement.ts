/**
 * 結算計算（純函式，不存取資料庫）。
 *
 * 規則（設計文件「分攤與結算規則」）：
 * 1. 加總每人在全部帳單的應分攤金額。均分帳單用「總額 ÷ 人數」的分數累加，不用浮點數、不先取整；
 *    自訂帳單直接用 charge。
 * 2. 每人的應分攤金額捨去小數，捨去後與帳單總額的差距就是餘數。
 * 3. 應分攤金額有小數的人，依已付款總額由少到多排列（沒付過款為 0，排最前），金額相同依 member_id 由小到大。
 * 4. 依序每人多負擔 1 個最小單位，直到餘數分完。每人最多多 1 個單位；應分攤剛好是整數的人不負擔餘數。
 * 5. 餘額 = 已付款 − 應分攤，正數應收、負數應付，全部合計為 0。
 * 6. 轉帳建議：每次讓欠最多的人轉給應收最多的人，金額取兩者較小值，直到全部歸零（最多 n − 1 筆）。
 */

export interface SettlementBill {
  payer_id: number;
  total: number;
  is_equal: boolean;
  shares: Array<{ member_id: number; charge: number | null }>;
}

export interface SettlementInput {
  currency: string;
  member_ids: number[];
  bills: SettlementBill[];
}

export interface Balance {
  member_id: number;
  paid: number;
  owed: number;
  balance: number;
}

export interface Transfer {
  from_member_id: number;
  to_member_id: number;
  amount: number;
}

export interface Settlement {
  currency: string;
  total: number;
  balances: Balance[];
  transfers: Transfer[];
}

// ---------------------------------------------------------------------------
// 分數（BigInt），分母恆為正且已約分
// ---------------------------------------------------------------------------

interface Fraction {
  num: bigint;
  den: bigint;
}

function gcd(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

function fraction(num: bigint, den: bigint): Fraction {
  const g = gcd(num, den) || 1n;
  return { num: num / g, den: den / g };
}

function add(a: Fraction, b: Fraction): Fraction {
  return fraction(a.num * b.den + b.num * a.den, a.den * b.den);
}

const ZERO: Fraction = { num: 0n, den: 1n };

/** 非負分數的整數部分 */
const floor = (f: Fraction) => f.num / f.den;
const isInteger = (f: Fraction) => f.num % f.den === 0n;

function toSafeNumber(value: bigint): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) throw new RangeError("amount out of range");
  return n;
}

// ---------------------------------------------------------------------------
// 計算
// ---------------------------------------------------------------------------

export function settle(input: SettlementInput): Settlement {
  const memberIds = new Set(input.member_ids);
  for (const bill of input.bills) {
    memberIds.add(bill.payer_id);
    for (const share of bill.shares) memberIds.add(share.member_id);
  }
  const ids = [...memberIds].sort((a, b) => a - b);

  const paid = new Map<number, bigint>(ids.map((id) => [id, 0n]));
  const owedExact = new Map<number, Fraction>(ids.map((id) => [id, ZERO]));
  let total = 0n;

  // 1. 加總已付款與精確的應分攤金額
  for (const bill of input.bills) {
    const billTotal = BigInt(bill.total);
    total += billTotal;
    paid.set(bill.payer_id, paid.get(bill.payer_id)! + billTotal);

    if (bill.shares.length === 0) throw new Error("bill has no shares");
    const equalShare = fraction(billTotal, BigInt(bill.shares.length));
    for (const share of bill.shares) {
      const amount = bill.is_equal ? equalShare : fraction(BigInt(share.charge ?? 0), 1n);
      owedExact.set(share.member_id, add(owedExact.get(share.member_id)!, amount));
    }
  }

  // 2. 捨去小數，計算餘數
  const owed = new Map<number, bigint>(ids.map((id) => [id, floor(owedExact.get(id)!)]));
  let remainder = total - [...owed.values()].reduce((a, b) => a + b, 0n);

  // 3–4. 有小數的人依已付款由少到多、member_id 由小到大，各多負擔 1 個單位
  const candidates = ids
    .filter((id) => !isInteger(owedExact.get(id)!))
    .sort((a, b) => {
      const diff = paid.get(a)! - paid.get(b)!;
      return diff !== 0n ? (diff < 0n ? -1 : 1) : a - b;
    });
  for (const id of candidates) {
    if (remainder <= 0n) break;
    owed.set(id, owed.get(id)! + 1n);
    remainder -= 1n;
  }
  if (remainder !== 0n) {
    // 數學上不會發生：餘數等於所有小數部分的和，必小於有小數的人數
    throw new Error("settlement remainder could not be distributed");
  }

  // 5. 餘額
  const balances: Balance[] = ids.map((id) => ({
    member_id: id,
    paid: toSafeNumber(paid.get(id)!),
    owed: toSafeNumber(owed.get(id)!),
    balance: toSafeNumber(paid.get(id)! - owed.get(id)!),
  }));

  return {
    currency: input.currency,
    total: toSafeNumber(total),
    balances,
    transfers: suggestTransfers(balances),
  };
}

/** 6. 欠最多的人轉給應收最多的人；金額相同時 member_id 小的優先 */
export function suggestTransfers(balances: Balance[]): Transfer[] {
  const debtors = balances.filter((b) => b.balance < 0).map((b) => ({ id: b.member_id, amount: -b.balance }));
  const creditors = balances.filter((b) => b.balance > 0).map((b) => ({ id: b.member_id, amount: b.balance }));
  const byLargest = (a: { id: number; amount: number }, b: { id: number; amount: number }) =>
    b.amount - a.amount || a.id - b.id;

  const transfers: Transfer[] = [];
  while (debtors.length > 0 && creditors.length > 0) {
    debtors.sort(byLargest);
    creditors.sort(byLargest);
    const debtor = debtors[0]!;
    const creditor = creditors[0]!;
    const amount = Math.min(debtor.amount, creditor.amount);
    transfers.push({ from_member_id: debtor.id, to_member_id: creditor.id, amount });
    debtor.amount -= amount;
    creditor.amount -= amount;
    if (debtor.amount === 0) debtors.shift();
    if (creditor.amount === 0) creditors.shift();
  }
  return transfers;
}
