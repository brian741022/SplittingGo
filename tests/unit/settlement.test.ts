import { describe, expect, it } from "vitest";
import { settle, suggestTransfers, type SettlementBill } from "@/lib/settlement";

const equal = (payer: number, total: number, members: number[]): SettlementBill => ({
  payer_id: payer,
  total,
  is_equal: true,
  shares: members.map((member_id) => ({ member_id, charge: null })),
});

const custom = (payer: number, shares: Record<number, number>): SettlementBill => ({
  payer_id: payer,
  total: Object.values(shares).reduce((a, b) => a + b, 0),
  is_equal: false,
  shares: Object.entries(shares).map(([id, charge]) => ({ member_id: Number(id), charge })),
});

/** 每個結果都必須滿足的性質 */
function checkInvariants(result: ReturnType<typeof settle>, input: Parameters<typeof settle>[0]) {
  expect(result.balances.reduce((a, b) => a + b.balance, 0)).toBe(0);
  expect(result.balances.reduce((a, b) => a + b.owed, 0)).toBe(result.total);
  expect(result.total).toBe(input.bills.reduce((a, b) => a + b.total, 0));
  expect(result.transfers.length).toBeLessThanOrEqual(Math.max(result.balances.length - 1, 0));

  // 轉帳後全部歸零
  const net = new Map(result.balances.map((b) => [b.member_id, b.balance]));
  for (const t of result.transfers) {
    expect(t.amount).toBeGreaterThan(0);
    net.set(t.from_member_id, net.get(t.from_member_id)! + t.amount);
    net.set(t.to_member_id, net.get(t.to_member_id)! - t.amount);
  }
  expect([...net.values()].every((v) => v === 0)).toBe(true);
}

describe("settle", () => {
  it("matches the design document example", () => {
    // 午餐 1,000 元由成員 1 付款，1、2、3 均分；車資 300 元由成員 2 付款，2、3 均分
    const input = { currency: "TWD", member_ids: [1, 2, 3], bills: [equal(1, 1000, [1, 2, 3]), equal(2, 300, [2, 3])] };
    const result = settle(input);
    expect(result).toEqual({
      currency: "TWD",
      total: 1300,
      balances: [
        { member_id: 1, paid: 1000, owed: 333, balance: 667 },
        { member_id: 2, paid: 300, owed: 483, balance: -183 },
        { member_id: 3, paid: 0, owed: 484, balance: -484 },
      ],
      transfers: [
        { from_member_id: 3, to_member_id: 1, amount: 484 },
        { from_member_id: 2, to_member_id: 1, amount: 183 },
      ],
    });
    checkInvariants(result, input);
  });

  it("sums fractions across bills before rounding", () => {
    // 每筆 100 ÷ 3 = 33⅓，三筆合計每人剛好 100，不應出現任何餘數
    const input = { currency: "TWD", member_ids: [1, 2, 3], bills: [equal(1, 100, [1, 2, 3]), equal(2, 100, [1, 2, 3]), equal(3, 100, [1, 2, 3])] };
    const result = settle(input);
    expect(result.balances.map((b) => b.owed)).toEqual([100, 100, 100]);
    expect(result.transfers).toEqual([]);
    checkInvariants(result, input);
  });

  it("gives the remainder to non-payers first, then the smallest payers, then the smallest id", () => {
    // 10 ÷ 4 = 2.5，餘數 2；成員 2、3、4 都沒付過款，member_id 小的 2、3 各多 1，付款人 1 不負擔
    const a = settle({ currency: "TWD", member_ids: [1, 2, 3, 4], bills: [equal(1, 10, [1, 2, 3, 4])] });
    expect(a.balances.map((b) => b.owed)).toEqual([2, 3, 3, 2]);

    // 只有 1 元餘數，兩位沒付款者相同時 member_id 小的負擔
    const b = settle({ currency: "TWD", member_ids: [1, 2, 3], bills: [equal(1, 4, [1, 2, 3])] });
    expect(b.balances.map((x) => x.owed)).toEqual([1, 2, 1]);

    // 都付過款時，付最少的人先負擔
    const c = settle({
      currency: "TWD",
      member_ids: [1, 2, 3],
      bills: [equal(1, 50, [1, 2, 3]), custom(2, { 2: 7 }), custom(3, { 3: 5 })],
    });
    // 50 ÷ 3 = 16⅔ → 捨去 16、餘數 2；已付款 1:50、2:7、3:5 → 成員 3、2 各多 1
    expect(c.balances.map((x) => x.owed)).toEqual([16, 24, 22]);
  });

  it("never adds more than one unit per person and skips people with whole amounts", () => {
    const input = {
      currency: "TWD",
      member_ids: [1, 2, 3, 4, 5],
      bills: [equal(1, 7, [1, 2, 3]), equal(2, 11, [1, 2, 3]), custom(4, { 4: 9, 5: 1 })],
    };
    const result = settle(input);
    // 1、2、3 各 6，剛好整除，沒有餘數；4、5 是自訂整數
    expect(result.balances.map((b) => b.owed)).toEqual([6, 6, 6, 9, 1]);
    checkInvariants(result, input);

    const exact = settle({ currency: "TWD", member_ids: [1, 2, 3, 4], bills: [equal(1, 5, [1, 2, 3]), custom(4, { 4: 3 })] });
    // 5 ÷ 3 = 1⅔ → 捨去後合計 3，餘數 2；成員 4 金額為整數不參與
    const owed = exact.balances.map((b) => b.owed);
    expect(owed).toEqual([1, 2, 2, 3]);
  });

  it("includes members without bills and handles an empty event", () => {
    const empty = settle({ currency: "JPY", member_ids: [2, 1], bills: [] });
    expect(empty).toEqual({
      currency: "JPY",
      total: 0,
      balances: [
        { member_id: 1, paid: 0, owed: 0, balance: 0 },
        { member_id: 2, paid: 0, owed: 0, balance: 0 },
      ],
      transfers: [],
    });
  });

  it("handles large amounts exactly", () => {
    // 合計超過安全整數時拒絕，而不是回傳不精確的數字
    const max = Number.MAX_SAFE_INTEGER;
    expect(() => settle({ currency: "TWD", member_ids: [1, 2], bills: [equal(1, max, [1, 2]), equal(2, max, [1, 2])] })).toThrow(RangeError);
    const safe = Number.MAX_SAFE_INTEGER; // 2^53 − 1，奇數
    const result = settle({ currency: "TWD", member_ids: [1, 2], bills: [equal(1, safe, [1, 2])] });
    expect(result.balances.map((b) => b.owed)).toEqual([(safe - 1) / 2, (safe + 1) / 2]);
  });

  it("keeps invariants on random events", () => {
    let seed = 42;
    const rand = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed % n;
    };
    for (let round = 0; round < 300; round++) {
      const members = Array.from({ length: 2 + rand(8) }, (_, i) => i + 1);
      const bills: SettlementBill[] = [];
      for (let i = 0; i < rand(12); i++) {
        const payer = members[rand(members.length)]!;
        const sharers = members.filter(() => rand(2) === 0);
        if (sharers.length === 0) sharers.push(payer);
        if (rand(3) === 0) {
          bills.push(custom(payer, Object.fromEntries(sharers.map((m) => [m, 1 + rand(500)]))));
        } else {
          bills.push(equal(payer, 1 + rand(5000), sharers));
        }
      }
      const input = { currency: "TWD", member_ids: members, bills };
      checkInvariants(settle(input), input);
    }
  });
});

describe("suggestTransfers", () => {
  it("matches the largest debtor with the largest creditor", () => {
    expect(
      suggestTransfers([
        { member_id: 1, paid: 0, owed: 0, balance: 50 },
        { member_id: 2, paid: 0, owed: 0, balance: 30 },
        { member_id: 3, paid: 0, owed: 0, balance: -60 },
        { member_id: 4, paid: 0, owed: 0, balance: -20 },
      ]),
    ).toEqual([
      { from_member_id: 3, to_member_id: 1, amount: 50 },
      { from_member_id: 4, to_member_id: 2, amount: 20 },
      { from_member_id: 3, to_member_id: 2, amount: 10 },
    ]);
  });
});
