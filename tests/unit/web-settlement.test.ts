import { describe, expect, it } from "vitest";
import { myStatus, sortTransfersForMe } from "@/web/settlement";

const settlement = {
  currency: "TWD",
  total: 1300,
  balances: [
    { member_id: 1, paid: 1000, owed: 333, balance: 667 },
    { member_id: 2, paid: 300, owed: 483, balance: -183 },
    { member_id: 3, paid: 0, owed: 484, balance: -484 },
    { member_id: 4, paid: 0, owed: 0, balance: 0 },
  ],
  transfers: [
    { from_member_id: 3, to_member_id: 1, amount: 484 },
    { from_member_id: 2, to_member_id: 1, amount: 183 },
  ],
};

describe("結算顯示", () => {
  it("我的狀態", () => {
    expect(myStatus(settlement, 1)).toEqual({ kind: "receive", amount: 667 });
    expect(myStatus(settlement, 2)).toEqual({ kind: "pay", amount: 183 });
    expect(myStatus(settlement, 4)).toEqual({ kind: "even", amount: 0 });
    expect(myStatus(settlement, 99)).toEqual({ kind: "even", amount: 0 });
  });

  it("和我有關的轉帳排前面", () => {
    expect(sortTransfersForMe(settlement.transfers, 2).map((t) => t.from_member_id)).toEqual([2, 3]);
    expect(sortTransfersForMe(settlement.transfers, 4)).toEqual(settlement.transfers);
  });
});
