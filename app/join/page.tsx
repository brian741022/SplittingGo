"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { useSession } from "@/web/auth";
import { AppShell } from "@/web/components/app-shell";
import { Field } from "@/web/components/field";
import { ApiRequestError, errorMessage } from "@/web/errors";
import type { EventItem } from "@/web/types";

/** 加入活動：從邀請連結（?code=）進來，或手動輸入邀請碼 */
export default function JoinPage() {
  return (
    <AppShell title="加入活動" backHref="/">
      <Suspense>
        <JoinForm />
      </Suspense>
    </AppShell>
  );
}

function joinErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.code === "NOT_FOUND") return "邀請碼錯誤或已失效，請向主揪索取新的邀請連結";
    if (error.code === "VALIDATION_ERROR") return "請輸入邀請碼";
  }
  return errorMessage(error);
}

function JoinForm() {
  const { api } = useSession();
  const router = useRouter();
  const fromLink = useSearchParams().get("code") ?? "";
  const [code, setCode] = useState(fromLink);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function join(e: FormEvent) {
    e.preventDefault();
    // 邀請碼都是大寫英數字，手動輸入時常會打成小寫
    const value = code.trim().toUpperCase();
    if (!value) {
      setError("請輸入邀請碼");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const event = await api.request<EventItem>("POST", "/events/join", { body: { invite_code: value } });
      router.replace(`/events/${event.event_id}`);
    } catch (err) {
      setError(joinErrorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={join} className="card space-y-4" noValidate>
      <p className="text-sm text-gray-600">
        {fromLink ? "你收到了一個活動邀請，加入後就能一起記帳。" : "輸入主揪給你的邀請碼。"}
      </p>
      <Field label="邀請碼" htmlFor="code" error={error ?? undefined}>
        <input id="code" className="input font-mono tracking-wider" value={code} autoComplete="off"
          autoCapitalize="characters" maxLength={32} onChange={(e) => setCode(e.target.value)} />
      </Field>
      <button type="submit" className="btn-primary w-full" disabled={busy}>
        {busy ? "加入中…" : "加入活動"}
      </button>
    </form>
  );
}
