"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useCurrency, useSession } from "../auth";
import { loadAll, useLoad, usePagedList } from "../hooks";
import type { Bill, EventItem, EventMember } from "../types";
import { BillCard } from "./bill-card";
import { LoadMore } from "./load-more";

type Filter = "all" | "paid" | "shared";

/** 帳單分頁 */
export function BillsTab({ event }: { event: EventItem }) {
  const { api, me } = useSession();
  const currency = useCurrency(event.currency);
  const [filter, setFilter] = useState<Filter>("all");
  const members = useLoad(
    () => loadAll((cursor) => api.list<EventMember>(`/events/${event.event_id}/members`, { limit: 100, cursor })),
    [api, event.event_id],
  );
  const byId = useMemo(() => new Map((members.data ?? []).map((m) => [m.member_id, m])), [members.data]);
  const bills = usePagedList(
    (cursor) =>
      api.list<Bill>(`/events/${event.event_id}/bills`, {
        limit: 20,
        cursor,
        payer_id: filter === "paid" ? me.member_id : undefined,
        member_id: filter === "shared" ? me.member_id : undefined,
      }),
    [api, event.event_id, filter, me.member_id],
  );

  if (!event.is_published) {
    return <p className="card py-10 text-center text-sm text-muted">發布後才能開始記帳</p>;
  }

  return (
    <div className="space-y-3 pb-20">
      <div className="flex gap-2">
        {(
          [
            ["all", "全部"],
            ["paid", "我付的"],
            ["shared", "我有分攤"],
          ] as const
        ).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
            className={`chip ${filter === key ? "chip-active" : ""}`}>
            {label}
          </button>
        ))}
      </div>

      {bills.items.length === 0 && bills.done && !bills.error ? (
        <p className="card py-10 text-center text-sm text-muted">
          {filter === "all" ? "還沒有帳單，按右下角新增第一筆" : "沒有符合條件的帳單"}
        </p>
      ) : (
        <ul className="card divide-y divide-edge p-0">
          {bills.items.map((bill) => (
            <li key={bill.bill_id}>
              <BillCard bill={bill} payer={byId.get(bill.payer_id)} currency={currency} myId={me.member_id} />
            </li>
          ))}
        </ul>
      )}
      <LoadMore loading={bills.loading} done={bills.done} error={bills.error}
        onLoadMore={bills.loadMore} onRetry={bills.retry} />

      <Link href={`/games/events/${event.event_id}/bills/new`} aria-label="新增帳單"
        className="btn-primary fixed right-[max(1.25rem,calc(50%-14.75rem))] bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-10 px-6 py-3.5 text-base">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.6} aria-hidden>
          <path d="M12 5v14M5 12h14" strokeLinecap="round" />
        </svg>
        記一筆
      </Link>
    </div>
  );
}
