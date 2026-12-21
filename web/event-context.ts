"use client";

import type { ApiClient } from "./api-client";
import { loadAll } from "./hooks";
import type { EventItem, EventMember } from "./types";

/** 帳單頁面需要的活動資料與完整成員名單 */
export async function loadEventWithMembers(api: ApiClient, eventId: number) {
  const [event, members] = await Promise.all([
    api.request<EventItem>("GET", `/events/${eventId}`),
    loadAll((cursor) => api.list<EventMember>(`/events/${eventId}/members`, { limit: 100, cursor })),
  ]);
  return { event, members };
}
