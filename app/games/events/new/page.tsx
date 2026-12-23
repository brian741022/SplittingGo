"use client";

import { useRouter } from "next/navigation";
import { useSession } from "@/web/auth";
import { AppShell } from "@/web/components/app-shell";
import { EventForm } from "@/web/components/event-form";
import { emptyEventForm, toEventPayload } from "@/web/event-form";
import type { EventItem } from "@/web/types";

/** 建立活動：建立後是草稿，進入活動首頁 */
export default function NewEventPage() {
  const { api } = useSession();
  const router = useRouter();
  return (
    <AppShell title="建立揪團" backHref="/games">
      <p className="mb-4 text-sm text-muted">建立後先存成草稿，只有你看得到。編輯完成再發布給成員。</p>
      <EventForm
        initial={emptyEventForm()}
        submitLabel="建立揪團"
        onSubmit={async (values) => {
          const event = await api.request<EventItem>("POST", "/events", { body: toEventPayload(values) });
          router.replace(`/games/events/${event.event_id}`);
        }}
      />
    </AppShell>
  );
}
