"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSession } from "../auth";
import { errorMessage } from "../errors";
import { usePagedList } from "../hooks";
import type { EventItem, EventMember } from "../types";
import { Avatar } from "./avatar";
import { ConfirmDialog } from "./confirm-dialog";
import { InviteCard } from "./invite-card";
import { LoadMore } from "./load-more";
import { Sheet, SheetButton } from "./sheet";

type Pending = { kind: "remove" | "leave"; member: EventMember } | null;

/** 成員分頁：成員列表、主揪管理、邀請、退出活動 */
export function MembersTab({ event, onEventChange }: { event: EventItem; onEventChange: () => void }) {
  const { api, me } = useSession();
  const router = useRouter();
  const [version, setVersion] = useState(0);
  const members = usePagedList(
    (cursor) => api.list<EventMember>(`/events/${event.event_id}/members`, { limit: 100, cursor }),
    [api, event.event_id, version],
  );
  const [selected, setSelected] = useState<EventMember | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inviteCode, setInviteCode] = useState(event.invite_code ?? null);

  const refresh = () => {
    setVersion((v) => v + 1);
    onEventChange();
  };

  async function run(action: () => Promise<unknown>, after: () => void) {
    setBusy(true);
    setError(null);
    try {
      await action();
      after();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
      setSelected(null);
      setPending(null);
    }
  }

  const setHost = (member: EventMember, isHost: boolean) =>
    run(
      () => api.request("PATCH", `/events/${event.event_id}/members/${member.member_id}`, { body: { is_host: isHost } }),
      refresh,
    );

  const remove = (member: EventMember, leaving: boolean) =>
    run(
      () => api.request("DELETE", `/events/${event.event_id}/members/${member.member_id}`),
      leaving ? () => router.replace("/") : refresh,
    );

  const meInList = members.items.find((m) => m.member_id === me.member_id);

  return (
    <div className="space-y-4">
      {event.is_host &&
        (event.is_published && inviteCode ? (
          <InviteCard event={{ ...event, invite_code: inviteCode }} onCodeChange={setInviteCode} />
        ) : (
          <p className="card text-sm text-gray-500">發布活動後就能分享邀請連結給團員。</p>
        ))}

      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <ul className="card divide-y divide-gray-100 p-0">
        {members.items.map((member) => {
          const isMe = member.member_id === me.member_id;
          return (
            <li key={member.member_id} className="flex items-center gap-3 px-4 py-3">
              <Avatar member={member} />
              <span className="flex-1 truncate">
                {member.display_name}
                {isMe && <span className="ml-1 text-sm text-gray-400">（你）</span>}
              </span>
              {member.is_host && <span className="badge bg-line-light text-line-dark">主揪</span>}
              {event.is_host && (
                <button type="button" aria-label={`管理 ${member.display_name}`} onClick={() => setSelected(member)}
                  className="rounded-full p-1.5 text-gray-400 active:bg-gray-100">
                  <svg viewBox="0 0 24 24" className="size-5" fill="currentColor">
                    <circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" />
                  </svg>
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <LoadMore loading={members.loading} done={members.done} error={members.error}
        onLoadMore={members.loadMore} onRetry={members.retry} />

      {meInList && (
        <button type="button" className="w-full py-2 text-sm text-red-600"
          onClick={() => setPending({ kind: "leave", member: meInList })}>
          退出活動
        </button>
      )}

      <Sheet open={selected !== null} title={selected?.display_name ?? ""} onClose={() => setSelected(null)}>
        {selected && (
          <>
            <SheetButton onClick={() => void setHost(selected, !selected.is_host)}>
              {selected.is_host ? "取消主揪" : "設為主揪"}
            </SheetButton>
            {selected.member_id !== me.member_id && (
              <SheetButton danger onClick={() => {
                setPending({ kind: "remove", member: selected });
                setSelected(null);
              }}>
                移除成員
              </SheetButton>
            )}
          </>
        )}
      </Sheet>

      <ConfirmDialog
        open={pending !== null}
        title={pending?.kind === "leave" ? "退出這個活動？" : `移除 ${pending?.member.display_name}？`}
        confirmLabel={pending?.kind === "leave" ? "退出" : "移除"}
        danger
        busy={busy}
        onConfirm={() => pending && void remove(pending.member, pending.kind === "leave")}
        onCancel={() => setPending(null)}
      >
        {pending?.kind === "leave"
          ? "退出後就看不到這個活動，要再加入需要新的邀請。已有帳單紀錄的成員不能退出。"
          : "已有建立、付款或分攤紀錄的成員不能移除。"}
      </ConfirmDialog>
    </div>
  );
}
