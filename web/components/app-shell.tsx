"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useSession } from "../auth";
import { Avatar } from "./avatar";
import { Logo, Mountains } from "./scenery";

/**
 * 頁面外框：上方標題列（返回、標題、自己的頭像）與內容區。
 * 給了 cover 時，標題列疊在夕陽漸層封面上，cover 放封面內容（例如揪團名稱）。
 */
export function AppShell({
  title,
  backHref,
  actions,
  cover,
  logo,
  children,
}: {
  title: string;
  backHref?: string;
  actions?: ReactNode;
  cover?: ReactNode;
  /** 標題前顯示 App 標誌（首頁用） */
  logo?: boolean;
  children: ReactNode;
}) {
  const { me } = useSession();
  const onCover = cover !== undefined;
  const header = (
    <header
      className={`flex h-14 items-center gap-2 px-3 ${
        onCover ? "relative text-white" : "sticky top-0 z-10 bg-sand/90 backdrop-blur"
      }`}>
      {backHref ? (
        <Link href={backHref} aria-label="返回"
          className={`-ml-0.5 flex size-9 items-center justify-center rounded-full ${
            onCover ? "bg-white/25 active:bg-white/40" : "text-ink/80 active:bg-edge"
          }`}>
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.4}>
            <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
      ) : (
        <span className="size-1" />
      )}
      {logo && <Logo className="size-7 shrink-0" />}
      {onCover ? (
        <h1 className="sr-only">{title}</h1>
      ) : (
        <h1 className="truncate font-display text-xl">{title}</h1>
      )}
      <span className="flex-1" />
      {actions}
      <span className="flex items-center gap-2 rounded-full ring-2 ring-white" title={me.display_name}>
        <Avatar member={me} size="sm" />
      </span>
    </header>
  );

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col">
      {onCover ? (
        <div className="bg-sunset relative overflow-hidden pb-14">
          <Sun className="absolute top-12 right-6" />
          {header}
          <div className="relative px-5 pt-2 text-white">{cover}</div>
          <Mountains className="absolute inset-x-0 bottom-0 h-16 w-full" />
        </div>
      ) : (
        header
      )}
      <main className={`flex-1 px-4 pb-6 ${onCover ? "-mt-6 relative" : "pt-2"}`}>{children}</main>
    </div>
  );
}

function Sun({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 54 54" className={`size-14 ${className ?? ""}`} aria-hidden>
      <circle cx="27" cy="27" r="22" fill="#fff" opacity=".3" />
      <circle cx="27" cy="27" r="14" fill="#fff" opacity=".65" />
    </svg>
  );
}
