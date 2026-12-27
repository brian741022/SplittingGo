"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import { useSession } from "@/web/auth";
import { AppShell } from "@/web/components/app-shell";
import { Field } from "@/web/components/field";
import { ApiRequestError, errorMessage } from "@/web/errors";
import type { EventItem } from "@/web/types";

/**
 * 加入揪團：點邀請連結或掃 QR Code（?code=）進來時直接加入，不用再按按鈕。
 * 沒有帶邀請碼時才顯示輸入框（備用，畫面上沒有入口）。
 */
export default function JoinPage() {
  return (
    <AppShell title="加入揪團" backHref="/games">
      <Suspense>
        <Join />
      </Suspense>
    </AppShell>
  );
}

function joinErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.code === "NOT_FOUND") return "邀請連結錯誤或已失效，請向主揪索取新的邀請連結";
    if (error.code === "VALIDATION_ERROR") return "請輸入邀請碼";
  }
  return errorMessage(error);
}

/** 邀請碼都是大寫英數字，手動輸入時常會打成小寫 */
const normalize = (code: string) => code.trim().toUpperCase();

function useJoin() {
  const { api } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const join = async (code: string) => {
    setBusy(true);
    setError(null);
    try {
      const event = await api.request<EventItem>("POST", "/events/join", { body: { invite_code: code } });
      router.replace(`/games/events/${event.event_id}`);
    } catch (err) {
      setError(joinErrorMessage(err));
      setBusy(false);
    }
  };
  return { busy, error, setError, join };
}

function Join() {
  const fromLink = normalize(useSearchParams().get("code") ?? "");
  return fromLink ? <JoinFromLink code={fromLink} /> : <JoinByCode />;
}

function JoinFromLink({ code }: { code: string }) {
  const { busy, error, join } = useJoin();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void join(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  if (!error) {
    return <p className="py-10 text-center text-sm text-muted">{busy ? "正在加入揪團…" : "載入中…"}</p>;
  }
  return (
    <div className="card space-y-4 text-center">
      <p className="text-ink/80">{error}</p>
      <div className="flex justify-center gap-2">
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => void join(code)}>
          重試
        </button>
        <Link href="/games" className="btn-primary">
          我的揪團
        </Link>
      </div>
    </div>
  );
}

function JoinByCode() {
  const [code, setCode] = useState("");
  const { busy, error, setError, join } = useJoin();

  function submit(e: FormEvent) {
    e.preventDefault();
    const value = normalize(code);
    if (!value) setError("請輸入邀請碼");
    else void join(value);
  }

  return (
    <form onSubmit={submit} className="card space-y-4" noValidate>
      <p className="text-sm text-ink/80">輸入主揪給你的邀請碼。</p>
      <Field label="邀請碼" htmlFor="code" error={error ?? undefined}>
        <input id="code" className="input font-mono tracking-wider" value={code} autoComplete="off"
          autoCapitalize="characters" maxLength={32} onChange={(e) => setCode(e.target.value)} />
      </Field>
      <button type="submit" className="btn-primary w-full" disabled={busy}>
        {busy ? "加入中…" : "加入揪團"}
      </button>
    </form>
  );
}
