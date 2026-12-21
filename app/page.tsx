"use client";

import { useSession } from "@/web/auth";
import { AppShell } from "@/web/components/app-shell";

/** 我的活動（首頁）。活動列表在前端第 2 階段加入。 */
export default function HomePage() {
  const { me } = useSession();
  return (
    <AppShell title="我的活動">
      <section className="card space-y-2">
        <p className="text-lg font-semibold">嗨，{me.display_name}</p>
        <p className="text-sm text-gray-500">已用 LINE 登入。活動列表會在下一階段加入。</p>
      </section>
    </AppShell>
  );
}
