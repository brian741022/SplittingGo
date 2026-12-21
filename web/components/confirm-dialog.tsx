"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** 確認視窗；用原生 <dialog>，不用 window.confirm（LINE 內建瀏覽器的樣式不一致） */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl p-0 backdrop:bg-black/40"
    >
      <div className="space-y-3 p-5">
        <h2 className="text-lg font-semibold">{title}</h2>
        {children && <div className="text-sm text-gray-600">{children}</div>}
      </div>
      <div className="flex gap-2 border-t border-gray-100 p-3">
        <button type="button" className="btn-secondary flex-1" disabled={busy} onClick={onCancel}>
          取消
        </button>
        <button
          type="button"
          className={`btn-primary flex-1 ${danger ? "bg-red-500 active:bg-red-600" : ""}`}
          disabled={busy}
          onClick={onConfirm}
        >
          {busy ? "處理中…" : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
