"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** 底部選單（action sheet） */
export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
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
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="mx-auto mt-auto mb-0 w-full max-w-lg rounded-t-2xl p-0 backdrop:bg-black/40"
    >
      <div className="space-y-1 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <p className="px-2 py-2 text-center text-sm text-gray-500">{title}</p>
        {children}
        <button type="button" className="w-full rounded-xl py-3 text-gray-600 active:bg-gray-100" onClick={onClose}>
          取消
        </button>
      </div>
    </dialog>
  );
}

export function SheetButton({ onClick, danger, children }: { onClick: () => void; danger?: boolean; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      className={`w-full rounded-xl py-3 font-medium active:bg-gray-100 ${danger ? "text-red-600" : "text-gray-900"}`}>
      {children}
    </button>
  );
}
