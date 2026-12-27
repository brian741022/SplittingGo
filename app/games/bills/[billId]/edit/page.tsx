"use client";

import { useRouter } from "next/navigation";
import { useCurrency, useSession } from "@/web/auth";
import { billToForm } from "@/web/bill-form";
import { AppShell } from "@/web/components/app-shell";
import { BillForm } from "@/web/components/bill-form";
import { PageError, PageLoading } from "@/web/components/page-state";
import { ApiRequestError } from "@/web/errors";
import { loadEventWithMembers } from "@/web/event-context";
import { useLoad } from "@/web/hooks";
import { useIdParam } from "@/web/route-params";
import type { Bill, EventItem, EventMember } from "@/web/types";

/** 編輯帳單（限建立者），整筆以 PUT 更新 */
export default function EditBillPage() {
  const { api, me } = useSession();
  const billId = useIdParam("billId");
  const state = useLoad(async () => {
    if (billId === null) throw new ApiRequestError(404, "NOT_FOUND", "");
    const bill = await api.request<Bill>("GET", `/bills/${billId}`);
    if (bill.created_by !== me.member_id) throw new ApiRequestError(403, "FORBIDDEN", "");
    return { bill, ...(await loadEventWithMembers(api, bill.event_id)) };
  }, [api, billId, me.member_id]);

  return (
    <AppShell title="編輯帳單" backHref={`/games/bills/${billId}`}>
      {state.loading ? (
        <PageLoading />
      ) : state.error || !state.data ? (
        <PageError error={state.error} onRetry={() => void state.reload()} />
      ) : (
        <EditBill {...state.data} />
      )}
    </AppShell>
  );
}

function EditBill({ bill, event, members }: { bill: Bill; event: EventItem; members: EventMember[] }) {
  const { api } = useSession();
  const router = useRouter();
  const currency = useCurrency(event.currency);
  return (
    <BillForm
      eventId={event.event_id}
      currency={currency}
      members={members}
      initial={billToForm(bill, currency)}
      initialImage={bill.image_path ? { path: bill.image_path, url: bill.image_url } : null}
      submitLabel="儲存"
      onSubmit={async (payload) => {
        await api.request<Bill>("PUT", `/bills/${bill.bill_id}`, { body: payload });
        router.replace(`/games/bills/${bill.bill_id}`);
      }}
    />
  );
}
