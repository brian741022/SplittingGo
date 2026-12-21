"use client";

import { useEffect, useRef } from "react";
import { errorMessage } from "../errors";

/** 列表底部：捲到時自動載入下一頁；出錯時顯示重試 */
export function LoadMore({
  loading,
  done,
  error,
  onLoadMore,
  onRetry,
}: {
  loading: boolean;
  done: boolean;
  error: unknown;
  onLoadMore: () => void;
  onRetry: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || done || error) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) onLoadMore();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [done, error, onLoadMore]);

  if (error) {
    return (
      <div className="flex flex-col items-center gap-2 py-4 text-sm text-gray-600">
        <p>{errorMessage(error)}</p>
        <button type="button" className="btn-secondary py-2" onClick={onRetry}>
          重試
        </button>
      </div>
    );
  }
  if (done) return null;
  return (
    <div ref={ref} className="py-4 text-center text-sm text-gray-400">
      {loading ? "載入中…" : ""}
    </div>
  );
}
