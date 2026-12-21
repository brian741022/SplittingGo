"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useSession } from "@/web/auth";
import { AppShell } from "@/web/components/app-shell";
import { EventCard } from "@/web/components/event-card";
import { LoadMore } from "@/web/components/load-more";
import { flattenCategories } from "@/web/format";
import { useLoad, usePagedList } from "@/web/hooks";
import type { CategoryNode, EventItem } from "@/web/types";

type StatusFilter = "all" | "draft";

/** 我的活動（首頁） */
export default function HomePage() {
  const { api } = useSession();
  const [status, setStatus] = useState<StatusFilter>("all");
  const [categoryId, setCategoryId] = useState<number | null>(null);

  const categories = useLoad(() => api.request<CategoryNode[]>("GET", "/categories"), [api]);
  const categoryOptions = useMemo(() => flattenCategories(categories.data ?? []), [categories.data]);

  const events = usePagedList(
    (cursor) =>
      api.list<EventItem>("/events", {
        limit: 20,
        cursor,
        is_published: status === "draft" ? false : undefined,
        category_id: categoryId ?? undefined,
      }),
    [api, status, categoryId],
  );
  const filtered = status !== "all" || categoryId !== null;

  return (
    <AppShell title="我的揪團">
      <div className="space-y-4">
        <Link href="/events/new" className="btn-primary w-full">
          ＋ 建立揪團
        </Link>

        <div className="flex items-center gap-2">
          {(["all", "draft"] as const).map((s) => (
            <button key={s} type="button" onClick={() => setStatus(s)} aria-pressed={status === s}
              className={`chip ${status === s ? "chip-active" : ""}`}>
              {s === "all" ? "全部" : "草稿"}
            </button>
          ))}
          {categoryOptions.length > 0 && (
            <select aria-label="分類" className="input ml-auto w-auto py-1.5 text-sm" value={categoryId ?? ""}
              onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : null)}>
              <option value="">所有分類</option>
              {categoryOptions.map((c) => (
                <option key={c.category_id} value={c.category_id}>
                  {c.label}
                </option>
              ))}
            </select>
          )}
        </div>

        {events.items.length === 0 && events.done && !events.error ? (
          <div className="card space-y-2 py-10 text-center text-gray-500">
            {filtered ? (
              <p>沒有符合條件的揪團</p>
            ) : (
              <>
                <p className="font-medium text-gray-700">還沒有揪團</p>
                <p className="text-sm">建立一個揪團，或請主揪把邀請連結、QR Code 傳給你。</p>
              </>
            )}
          </div>
        ) : (
          <ul className="space-y-3">
            {events.items.map((event) => (
              <li key={event.event_id}>
                <EventCard event={event} />
              </li>
            ))}
          </ul>
        )}
        <LoadMore loading={events.loading} done={events.done} error={events.error}
          onLoadMore={events.loadMore} onRetry={events.retry} />

        <p className="pt-2 text-center">
          <Link href="/help" className="text-sm text-gray-500 underline">
            使用說明
          </Link>
        </p>
      </div>
    </AppShell>
  );
}
