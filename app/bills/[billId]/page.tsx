"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useCurrency, useSession } from "@/web/auth";
import { AppShell } from "@/web/components/app-shell";
import { Avatar } from "@/web/components/avatar";
import { ConfirmDialog } from "@/web/components/confirm-dialog";
import { PageError, PageLoading } from "@/web/components/page-state";
import { ApiRequestError, errorMessage } from "@/web/errors";
import { loadEventWithMembers } from "@/web/event-context";
import { useLoad } from "@/web/hooks";
import { formatAmount } from "@/web/money";
import { useIdParam } from "@/web/route-params";
import type { Bill, EventItem, EventMember, Member } from "@/web/types";

const timeFormat = new Intl.DateTimeFormat("zh-TW", {
  timeZone: "Asia/Taipei",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** 帳單明細 */
export default function BillPage() {
  const { api } = useSession();
  const billId = useIdParam("billId");
  const state = useLoad(async () => {
    if (billId === null) throw new ApiRequestError(404, "NOT_FOUND", "");
    const bill = await api.request<Bill>("GET", `/bills/${billId}`);
    return { bill, ...(await loadEventWithMembers(api, bill.event_id)) };
  }, [api, billId]);

  return (
    <AppShell title="帳單明細" backHref={state.data ? `/events/${state.data.event.event_id}` : "/"}>
      {state.loading ? (
        <PageLoading />
      ) : state.error || !state.data ? (
        <PageError error={state.error} onRetry={() => void state.reload()} />
      ) : (
        <BillDetail {...state.data} />
      )}
    </AppShell>
  );
}

function BillDetail({ bill, event, members }: { bill: Bill; event: EventItem; members: EventMember[] }) {
  const { api, me } = useSession();
  const router = useRouter();
  const currency = useCurrency(event.currency);
  const byId = useMemo(() => new Map<number, Member>(members.map((m) => [m.member_id, m])), [members]);
  const name = (id: number) => byId.get(id)?.display_name ?? "已離開的成員";
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(false);
  const isCreator = bill.created_by === me.member_id;

  async function remove() {
    setDeleting(true);
    try {
      await api.request("DELETE", `/bills/${bill.bill_id}`);
      router.replace(`/events/${event.event_id}`);
    } catch (e) {
      setError(errorMessage(e));
      setConfirmDelete(false);
      setDeleting(false);
    }
  }

  const row = (id: number, right: string) => {
    const m = byId.get(id);
    return (
      <li key={id} className="flex items-center gap-3 px-4 py-2.5">
        {m ? <Avatar member={m} size="sm" /> : <span className="size-8 rounded-full bg-gray-100" />}
        <span className="flex-1 truncate">
          {name(id)}
          {id === me.member_id && <span className="ml-1 text-sm text-gray-400">（你）</span>}
        </span>
        <span className="text-sm text-gray-600 tabular-nums">{right}</span>
      </li>
    );
  };

  return (
    <div className="space-y-4">
      <section className="card space-y-1 text-center">
        <p className="text-sm text-gray-500">{event.title}</p>
        <h2 className="text-lg font-semibold break-words">{bill.title}</h2>
        <p className="text-3xl font-bold tabular-nums">{formatAmount(bill.total, currency)}</p>
        <p className="text-sm text-gray-500">由 {name(bill.payer_id)} 付款</p>
      </section>

      <section className="card space-y-2 p-0 pt-3">
        <h3 className="px-4 text-sm font-medium text-gray-500">
          {bill.split_mode === "equal" ? `均分，共 ${bill.shares.length} 人` : "自訂金額"}
        </h3>
        <ul className="divide-y divide-gray-100">
          {bill.shares.map((s) =>
            row(s.member_id, s.charge === null ? "均分" : formatAmount(s.charge, currency)),
          )}
        </ul>
        {bill.split_mode === "equal" && (
          <p className="px-4 pb-3 text-xs text-gray-400">均分的實際金額會在結算時加總全部帳單後計算。</p>
        )}
      </section>

      {(bill.content || bill.image_url) && (
        <section className="card space-y-3">
          {bill.content && <p className="text-sm whitespace-pre-wrap text-gray-700">{bill.content}</p>}
          {bill.image_url && (
            <button type="button" onClick={() => setZoom(true)} className="block w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={bill.image_url} alt="帳單照片" className="max-h-72 w-full rounded-xl object-cover" />
            </button>
          )}
        </section>
      )}

      <p className="text-center text-xs text-gray-400">
        {name(bill.created_by)} 建立於 {timeFormat.format(new Date(bill.create_time))}
        {bill.update_time && `，${timeFormat.format(new Date(bill.update_time))} 修改`}
      </p>

      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {isCreator && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn-secondary border-red-200 text-red-600" onClick={() => setConfirmDelete(true)}>
            刪除
          </button>
          <Link href={`/bills/${bill.bill_id}/edit`} className="btn-primary">
            編輯
          </Link>
        </div>
      )}

      {zoom && bill.image_url && (
        <button type="button" aria-label="關閉圖片" onClick={() => setZoom(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={bill.image_url} alt="帳單照片" className="max-h-full max-w-full object-contain" />
        </button>
      )}

      <ConfirmDialog open={confirmDelete} title="刪除這筆帳單？" confirmLabel="刪除" danger busy={deleting}
        onConfirm={() => void remove()} onCancel={() => setConfirmDelete(false)}>
        「{bill.title}」與分攤明細、照片會一起刪除，結算也會重新計算。
      </ConfirmDialog>
    </div>
  );
}
