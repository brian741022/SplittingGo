"use client";

import { useMemo } from "react";
import { useCurrency, useSession } from "../auth";
import { loadAll, useLoad } from "../hooks";
import { formatAmount } from "../money";
import { myStatus, sortTransfersForMe } from "../settlement";
import type { EventItem, EventMember, Settlement } from "../types";
import { Avatar } from "./avatar";
import { PageError, PageLoading } from "./page-state";

/** 結算分頁：我的狀態、轉帳建議、每人餘額 */
export function SettlementTab({ event }: { event: EventItem }) {
  const { api, me } = useSession();
  const currency = useCurrency(event.currency);
  const state = useLoad(async () => {
    const [settlement, members] = await Promise.all([
      api.request<Settlement>("GET", `/events/${event.event_id}/settlement`),
      loadAll((cursor) => api.list<EventMember>(`/events/${event.event_id}/members`, { limit: 100, cursor })),
    ]);
    return { settlement, members };
  }, [api, event.event_id]);
  const byId = useMemo(() => new Map((state.data?.members ?? []).map((m) => [m.member_id, m])), [state.data]);

  if (!event.is_published) {
    return <p className="card py-10 text-center text-sm text-gray-500">發布後才能開始記帳</p>;
  }
  if (state.loading) return <PageLoading />;
  if (state.error || !state.data) return <PageError error={state.error} onRetry={() => void state.reload()} />;

  const { settlement } = state.data;
  const money = (v: number) => formatAmount(v, currency);
  const name = (id: number) => (id === me.member_id ? "你" : (byId.get(id)?.display_name ?? "已離開的成員"));
  const status = myStatus(settlement, me.member_id);
  const transfers = sortTransfersForMe(settlement.transfers, me.member_id);

  if (settlement.total === 0) {
    return <p className="card py-10 text-center text-sm text-gray-500">還沒有帳單，新增帳單後就會算出誰該轉給誰</p>;
  }

  return (
    <div className="space-y-4">
      <section
        className={`card text-center ${
          status.kind === "receive" ? "bg-line-light" : status.kind === "pay" ? "bg-red-50" : ""
        }`}
      >
        <p className="text-sm text-gray-600">
          {status.kind === "receive" ? "你應收" : status.kind === "pay" ? "你應付" : "你已經結清"}
        </p>
        {status.kind !== "even" && (
          <p className={`text-3xl font-bold tabular-nums ${status.kind === "receive" ? "text-line-dark" : "text-red-600"}`}>
            {money(status.amount)}
          </p>
        )}
        <p className="mt-1 text-xs text-gray-500">揪團總花費 {money(settlement.total)}</p>
      </section>

      <section className="card space-y-2 p-0 pt-3">
        <h3 className="px-4 text-sm font-medium text-gray-500">轉帳建議</h3>
        {transfers.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-gray-500">大家都結清了，不需要轉帳</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {transfers.map((t) => {
              const mine = t.from_member_id === me.member_id || t.to_member_id === me.member_id;
              return (
                <li key={`${t.from_member_id}-${t.to_member_id}`}
                  className={`flex items-center gap-2 px-4 py-3 ${mine ? "bg-amber-50 font-medium" : ""}`}>
                  <span className="min-w-0 flex-1 truncate">
                    {name(t.from_member_id)} <span className="text-gray-400">→</span> {name(t.to_member_id)}
                  </span>
                  <span className="tabular-nums">{money(t.amount)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card space-y-2 p-0 pt-3">
        <h3 className="px-4 text-sm font-medium text-gray-500">每人明細</h3>
        <ul className="divide-y divide-gray-100">
          {settlement.balances.map((b) => {
            const m = byId.get(b.member_id);
            return (
              <li key={b.member_id} className="flex items-center gap-3 px-4 py-3">
                {m ? <Avatar member={m} size="sm" /> : <span className="size-8 rounded-full bg-gray-100" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate">{m?.display_name ?? "已離開的成員"}</p>
                  <p className="text-xs text-gray-500 tabular-nums">
                    已付 {money(b.paid)} · 應分攤 {money(b.owed)}
                  </p>
                </div>
                <span className={`font-semibold tabular-nums ${b.balance > 0 ? "text-line-dark" : b.balance < 0 ? "text-red-600" : "text-gray-400"}`}>
                  {b.balance > 0 ? "+" : ""}
                  {money(b.balance)}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <p className="px-2 text-xs leading-relaxed text-gray-400">
        結算每次即時計算，不記錄是否已還款。均分的金額會加總全部帳單後才取整數，零頭先由沒付過款的人負擔，再來是付款最少的人，每人最多多付 1 個最小單位（新台幣為 1 元）。帳單異動後，負擔零頭的人可能會改變。
      </p>
    </div>
  );
}
