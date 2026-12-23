"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useSession } from "@/web/auth";
import { AppShell } from "@/web/components/app-shell";
import { EventCard } from "@/web/components/event-card";
import { LoadMore } from "@/web/components/load-more";
import { Ridges } from "@/web/components/scenery";
import { flattenCategories } from "@/web/format";
import { useLoad, usePagedList } from "@/web/hooks";
import type { CategoryNode, EventItem } from "@/web/types";

type StatusFilter = "all" | "draft";

/** 我的揪團（首頁） */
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
    <AppShell title="我的揪團" logo>
      <div className="space-y-4 pb-20">
        <section className="bg-sunset relative h-36 overflow-hidden rounded-3xl p-5 text-white">
          <svg viewBox="0 0 54 54" className="absolute top-4 right-5 size-12" aria-hidden>
            <circle cx="27" cy="27" r="22" fill="#fff" opacity=".3" />
            <circle cx="27" cy="27" r="14" fill="#fff" opacity=".65" />
          </svg>
          <p className="relative font-display text-2xl">下一趟去哪？</p>
          <p className="relative mt-1 text-sm opacity-95">揪好朋友出去玩，帳交給我們算</p>
          <Ridges className="absolute inset-x-0 bottom-0 h-16 w-full" />
        </section>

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
          <div className="card space-y-2 py-10 text-center text-muted">
            {filtered ? (
              <p>沒有符合條件的揪團</p>
            ) : (
              <>
                <p className="font-medium text-ink/80">還沒有揪團</p>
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

        <Link href="/games/events/new"
          className="btn-primary fixed right-[max(1.25rem,calc(50%-14.75rem))] bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-10 px-6 py-3.5 text-base">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.6} aria-hidden>
            <path d="M12 5v14M5 12h14" strokeLinecap="round" />
          </svg>
          建立揪團
        </Link>

        <p className="pt-2 text-center">
          <Link href="/games/help" className="text-sm text-muted underline">
            使用說明
          </Link>
        </p>
      </div>
    </AppShell>
  );
}
