"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSession } from "@/web/auth";
import { AppShell } from "@/web/components/app-shell";
import { ConfirmDialog } from "@/web/components/confirm-dialog";
import { EventForm } from "@/web/components/event-form";
import { PageError, PageLoading } from "@/web/components/page-state";
import { ApiRequestError, errorMessage } from "@/web/errors";
import { diffEventPayload, eventToForm } from "@/web/event-form";
import { useLoad } from "@/web/hooks";
import { useIdParam } from "@/web/route-params";
import type { EventItem } from "@/web/types";

/** 編輯與刪除活動（主揪） */
export default function EditEventPage() {
  const { api } = useSession();
  const router = useRouter();
  const eventId = useIdParam("eventId");
  const backHref = `/games/events/${eventId}`;

  const state = useLoad(async () => {
    if (eventId === null) throw new ApiRequestError(404, "NOT_FOUND", "");
    const event = await api.request<EventItem>("GET", `/events/${eventId}`);
    if (!event.is_host) throw new ApiRequestError(403, "FORBIDDEN", "");
    // 草稿不能記帳，一定沒有帳單；已發布的活動查一筆就知道有沒有帳單
    const hasBills = event.is_published
      ? (await api.list("/events/" + eventId + "/bills", { limit: 1 })).data.length > 0
      : false;
    return { event, hasBills };
  }, [api, eventId]);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function remove() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.request("DELETE", `/events/${eventId}`);
      router.replace("/games");
    } catch (error) {
      setDeleteError(errorMessage(error));
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <AppShell title="編輯揪團" backHref={backHref}>
      {state.loading ? (
        <PageLoading />
      ) : state.error || !state.data ? (
        <PageError error={state.error} onRetry={() => void state.reload()} />
      ) : (
        <div className="space-y-8">
          <EventForm
            initial={eventToForm(state.data.event)}
            submitLabel="儲存"
            currencyLocked={state.data.hasBills}
            onSubmit={async (values) => {
              const changes = diffEventPayload(state.data!.event, values);
              if (Object.keys(changes).length > 0) {
                await api.request("PATCH", `/events/${eventId}`, { body: changes });
              }
              router.replace(backHref);
            }}
          />

          <section className="space-y-2 border-t border-edge pt-6">
            <button type="button" className="btn-secondary w-full border-red-200 text-red-600"
              disabled={state.data.hasBills} onClick={() => setConfirmDelete(true)}>
              刪除揪團
            </button>
            <p className="text-center text-xs text-muted">
              {state.data.hasBills ? "揪團已有帳單，不能刪除" : "刪除後無法復原"}
            </p>
            {deleteError && <p className="text-center text-sm text-red-600">{deleteError}</p>}
          </section>

          <ConfirmDialog open={confirmDelete} title="刪除這個揪團？" confirmLabel="刪除" danger busy={deleting}
            onConfirm={() => void remove()} onCancel={() => setConfirmDelete(false)}>
            「{state.data.event.title}」會連同成員名單一起刪除，無法復原。
          </ConfirmDialog>
        </div>
      )}
    </AppShell>
  );
}
