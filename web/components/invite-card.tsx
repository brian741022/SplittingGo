"use client";

import { useState } from "react";
import { useSession } from "../auth";
import { copyText } from "../clipboard";
import { errorMessage } from "../errors";
import { buildInviteMessage, buildInviteUrl } from "../invite";
import { initLiff, LIFF_ID } from "../liff";
import type { EventItem } from "../types";
import { ConfirmDialog } from "./confirm-dialog";

/** 主揪的邀請卡片：分享到 LINE、複製連結、重新產生邀請碼 */
export function InviteCard({ event, onCodeChange }: { event: EventItem; onCodeChange: (code: string) => void }) {
  const { api, me } = useSession();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const [busy, setBusy] = useState(false);
  const code = event.invite_code ?? "";
  const url = buildInviteUrl(LIFF_ID, code);

  const flash = (message: string) => {
    setError(null);
    setNotice(message);
    window.setTimeout(() => setNotice((m) => (m === message ? null : m)), 2500);
  };

  async function copy() {
    if (await copyText(url)) flash("已複製邀請連結");
    else setError("無法複製，請長按連結手動複製");
  }

  async function share() {
    setError(null);
    try {
      const liff = await initLiff();
      if (!liff.isApiAvailable("shareTargetPicker")) {
        await copy();
        return;
      }
      const result = await liff.shareTargetPicker([buildInviteMessage(event, me.display_name, url)]);
      if (result) flash("已分享邀請");
    } catch (e) {
      console.error("分享失敗", e);
      setError("分享失敗，可以改用複製連結");
    }
  }

  async function regenerate() {
    setBusy(true);
    try {
      const data = await api.request<{ invite_code: string }>("POST", `/events/${event.event_id}/invite-code`);
      onCodeChange(data.invite_code);
      setConfirmRegenerate(false);
      flash("已產生新的邀請碼");
    } catch (e) {
      setConfirmRegenerate(false);
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">邀請成員</h2>
        <span className="font-mono text-sm tracking-wider text-gray-500">{code}</span>
      </div>
      <p className="break-all rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-500 select-all">{url}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn-primary px-3" onClick={() => void share()}>
          分享到 LINE
        </button>
        <button type="button" className="btn-secondary px-3" onClick={() => void copy()}>
          複製連結
        </button>
      </div>
      <button type="button" className="w-full text-center text-sm text-gray-500 underline"
        onClick={() => setConfirmRegenerate(true)}>
        重新產生邀請碼
      </button>
      {notice && <p className="text-center text-sm text-line-dark" role="status">{notice}</p>}
      {error && <p className="text-center text-sm text-red-600">{error}</p>}

      <ConfirmDialog open={confirmRegenerate} title="重新產生邀請碼？" confirmLabel="重新產生" busy={busy}
        onConfirm={() => void regenerate()} onCancel={() => setConfirmRegenerate(false)}>
        舊的邀請連結會立刻失效，已加入的成員不受影響。
      </ConfirmDialog>
    </section>
  );
}
