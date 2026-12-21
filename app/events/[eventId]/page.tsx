"use client";

import Link from "next/link";
import { useState } from "react";
import { useCurrency, useSession } from "@/web/auth";
import { AppShell } from "@/web/components/app-shell";
import { ConfirmDialog } from "@/web/components/confirm-dialog";
import { BillsTab } from "@/web/components/bills-tab";
import { MembersTab } from "@/web/components/members-tab";
import { PageError, PageLoading } from "@/web/components/page-state";
import { ApiRequestError, errorMessage } from "@/web/errors";
import { formatSchedule } from "@/web/format";
import { useLoad } from "@/web/hooks";
import { useIdParam } from "@/web/route-params";
import type { EventItem } from "@/web/types";

const TABS = [
  { key: "bills", label: "帳單" },
  { key: "settle", label: "結算" },
  { key: "members", label: "成員" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

/** 活動首頁：活動資訊、發布、帳單／結算／成員分頁 */
export default function EventPage() {
  const { api } = useSession();
  const eventId = useIdParam("eventId");
  const state = useLoad(() => {
    if (eventId === null) return Promise.reject(new ApiRequestError(404, "NOT_FOUND", ""));
    return api.request<EventItem>("GET", `/events/${eventId}`);
  }, [api, eventId]);
  const event = state.data;

  return (
    <AppShell
      title={event?.title ?? "活動"}
      backHref="/"
      actions={
        event?.is_host && (
          <Link href={`/events/${event.event_id}/edit`} className="rounded-lg px-2 py-1 text-sm text-line-dark">
            編輯
          </Link>
        )
      }
    >
      {state.loading && !event ? (
        <PageLoading />
      ) : state.error || !event ? (
        <PageError error={state.error} onRetry={() => void state.reload()} />
      ) : (
        <EventBody event={event} onChange={state.setData} onReload={() => void state.reload()} />
      )}
    </AppShell>
  );
}

function EventBody({
  event,
  onChange,
  onReload,
}: {
  event: EventItem;
  onChange: (event: EventItem) => void;
  onReload: () => void;
}) {
  const { api } = useSession();
  const currency = useCurrency(event.currency);
  const [tab, setTab] = useState<TabKey>("bills");
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const schedule = formatSchedule(event);

  async function publish() {
    setPublishing(true);
    setPublishError(null);
    try {
      onChange(await api.request<EventItem>("PATCH", `/events/${event.event_id}`, { body: { is_published: true } }));
      setConfirmPublish(false);
    } catch (error) {
      setPublishError(errorMessage(error));
      setConfirmPublish(false);
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="card space-y-2">
        <div className="flex flex-wrap gap-2">
          {!event.is_published && <span className="badge bg-amber-100 text-amber-800">草稿</span>}
          {event.is_host && <span className="badge bg-line-light text-line-dark">你是主揪</span>}
          <span className="badge bg-gray-100 text-gray-600">{currency.name}（{currency.code}）</span>
          <span className="badge bg-gray-100 text-gray-600">{event.member_count} 人</span>
        </div>
        {schedule && <p className="text-sm text-gray-600">{schedule}</p>}
        {event.content && <p className="text-sm whitespace-pre-wrap text-gray-700">{event.content}</p>}
      </section>

      {!event.is_published && (
        <section className="card space-y-3 border border-amber-200 bg-amber-50">
          <p className="text-sm text-amber-900">這個活動還是草稿，只有你看得到。發布後成員才能加入和記帳。</p>
          <button type="button" className="btn-primary w-full" onClick={() => setConfirmPublish(true)}>
            發布活動
          </button>
          {publishError && <p className="text-sm text-red-600">{publishError}</p>}
        </section>
      )}

      <nav className="flex rounded-xl bg-gray-200 p-1" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`flex-1 rounded-lg py-2 text-sm font-medium ${tab === t.key ? "bg-white shadow-sm" : "text-gray-600"}`}>
            {t.label}
          </button>
        ))}
      </nav>

      {tab === "members" ? (
        <MembersTab event={event} onEventChange={onReload} />
      ) : tab === "bills" ? (
        <BillsTab event={event} />
      ) : (
        <section className="card py-10 text-center text-sm text-gray-500">
          {!event.is_published ? "發布後才能開始記帳" : `${TABS.find((t) => t.key === tab)?.label}功能會在下一階段加入`}
        </section>
      )}

      <ConfirmDialog open={confirmPublish} title="發布這個活動？" confirmLabel="發布" busy={publishing}
        onConfirm={() => void publish()} onCancel={() => setConfirmPublish(false)}>
        發布後成員可以用邀請連結加入並開始記帳。<strong className="text-gray-800">發布後不能改回草稿。</strong>
      </ConfirmDialog>
    </div>
  );
}
