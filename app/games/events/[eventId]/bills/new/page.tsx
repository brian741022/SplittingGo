"use client";

import { useRouter } from "next/navigation";
import { useCurrency, useSession } from "@/web/auth";
import { emptyBillForm } from "@/web/bill-form";
import { AppShell } from "@/web/components/app-shell";
import { BillForm } from "@/web/components/bill-form";
import { PageError, PageLoading } from "@/web/components/page-state";
import { ApiRequestError } from "@/web/errors";
import { loadEventWithMembers } from "@/web/event-context";
import { useLoad } from "@/web/hooks";
import { useIdParam } from "@/web/route-params";
import type { Bill, EventItem, EventMember } from "@/web/types";

/** 新增帳單 */
export default function NewBillPage() {
  const { api } = useSession();
  const eventId = useIdParam("eventId");
  const state = useLoad(async () => {
    if (eventId === null) throw new ApiRequestError(404, "NOT_FOUND", "");
    const data = await loadEventWithMembers(api, eventId);
    if (!data.event.is_published) throw new ApiRequestError(409, "EVENT_NOT_PUBLISHED", "");
    return data;
  }, [api, eventId]);

  return (
    <AppShell title="新增帳單" backHref={`/games/events/${eventId}`}>
      {state.loading ? (
        <PageLoading />
      ) : state.error || !state.data ? (
        <PageError error={state.error} onRetry={() => void state.reload()} />
      ) : (
        <NewBill event={state.data.event} members={state.data.members} />
      )}
    </AppShell>
  );
}

function NewBill({ event, members }: { event: EventItem; members: EventMember[] }) {
  const { api, me } = useSession();
  const router = useRouter();
  const currency = useCurrency(event.currency);
  return (
    <BillForm
      eventId={event.event_id}
      currency={currency}
      members={members}
      initial={emptyBillForm(me.member_id, members.map((m) => m.member_id))}
      initialImage={null}
      submitLabel="新增帳單"
      onSubmit={async (payload) => {
        const bill = await api.request<Bill>("POST", `/events/${event.event_id}/bills`, { body: payload });
        router.replace(`/games/bills/${bill.bill_id}`);
      }}
    />
  );
}
