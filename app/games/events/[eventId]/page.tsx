"use client";

import Link from "next/link";
import { useState } from "react";
import { useCurrency, useSession } from "@/web/auth";
import { AppShell } from "@/web/components/app-shell";
import { ConfirmDialog } from "@/web/components/confirm-dialog";
import { BillsTab } from "@/web/components/bills-tab";
import { MembersTab } from "@/web/components/members-tab";
import { SettlementTab } from "@/web/components/settlement-tab";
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
      title={event?.title ?? "揪團"}
      backHref="/games"
      cover={event ? <EventCover event={event} /> : null}
      actions={
        event?.is_host && (
          <Link href={`/games/events/${event.event_id}/edit`}
            className="rounded-full bg-white/25 px-3 py-1.5 text-sm font-bold active:bg-white/40">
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

function EventCover({ event }: { event: EventItem }) {
  const schedule = formatSchedule(event);
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        {!event.is_published && <span className="badge bg-white/90 text-brand-dark">草稿</span>}
        {event.is_host && <span className="badge bg-white/25">你是主揪</span>}
      </div>
      <h2 className="font-display text-[26px] leading-snug break-words">{event.title}</h2>
      <p className="flex flex-wrap gap-x-3 text-sm opacity-95">
        {schedule && <span>{schedule}</span>}
        <span>{event.member_count} 人</span>
      </p>
    </div>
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
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted">幣別</span>
          <span className="font-bold">{currency.name}（{currency.code}）</span>
        </div>
        {event.content && <p className="border-t border-edge pt-2 text-sm whitespace-pre-wrap text-ink/80">{event.content}</p>}
      </section>

      {!event.is_published && (
        <section className="card space-y-3 border border-amber-200 bg-amber-50">
          <p className="text-sm text-amber-900">這個揪團還是草稿，只有你看得到。發布後成員才能加入和記帳。</p>
          <button type="button" className="btn-primary w-full" onClick={() => setConfirmPublish(true)}>
            發布揪團
          </button>
          {publishError && <p className="text-sm text-red-600">{publishError}</p>}
        </section>
      )}

      <nav className="flex rounded-2xl bg-white p-1 shadow-[0_2px_8px_rgba(23,58,79,0.05)]" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`flex-1 rounded-xl py-2 font-display transition ${tab === t.key ? "bg-brand text-white" : "text-muted"}`}>
            {t.label}
          </button>
        ))}
      </nav>

      {tab === "members" ? (
        <MembersTab event={event} onEventChange={onReload} />
      ) : tab === "bills" ? (
        <BillsTab event={event} />
      ) : (
        <SettlementTab event={event} />
      )}

      <ConfirmDialog open={confirmPublish} title="發布這個揪團？" confirmLabel="發布" busy={publishing}
        onConfirm={() => void publish()} onCancel={() => setConfirmPublish(false)}>
        發布後成員可以用邀請連結加入並開始記帳。<strong className="text-ink">發布後不能改回草稿。</strong>
      </ConfirmDialog>
    </div>
  );
}
