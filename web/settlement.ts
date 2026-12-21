import type { Settlement, Transfer } from "./types";

/** 和自己有關的轉帳排前面，其餘維持 API 的順序 */
export function sortTransfersForMe(transfers: Transfer[], myId: number): Transfer[] {
  const mine = (t: Transfer) => t.from_member_id === myId || t.to_member_id === myId;
  return [...transfers.filter(mine), ...transfers.filter((t) => !mine(t))];
}

/** 我的狀態：應收、應付或已結清 */
export function myStatus(settlement: Settlement, myId: number): { kind: "receive" | "pay" | "even"; amount: number } {
  const balance = settlement.balances.find((b) => b.member_id === myId)?.balance ?? 0;
  if (balance > 0) return { kind: "receive", amount: balance };
  if (balance < 0) return { kind: "pay", amount: -balance };
  return { kind: "even", amount: 0 };
}
