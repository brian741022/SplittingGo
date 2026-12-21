"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useSession } from "../auth";
import { Avatar } from "./avatar";

/** 頁面外框：上方標題列（返回、標題、自己的頭像）與內容區 */
export function AppShell({
  title,
  backHref,
  actions,
  children,
}: {
  title: string;
  backHref?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { me } = useSession();
  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col">
      <header className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b border-gray-200 bg-white px-3">
        {backHref ? (
          <Link href={backHref} className="-ml-1 rounded-full p-2 text-gray-600 hover:bg-gray-100" aria-label="返回">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
        ) : (
          <span className="size-2" />
        )}
        <h1 className="flex-1 truncate text-lg font-semibold">{title}</h1>
        {actions}
        <span className="flex items-center gap-2" title={me.display_name}>
          <Avatar member={me} size="sm" />
        </span>
      </header>
      <main className="flex-1 px-4 py-4">{children}</main>
    </div>
  );
}
