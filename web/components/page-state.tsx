import Link from "next/link";
import { errorMessage } from "../errors";

/** 頁面內的載入中、錯誤狀態 */
export function PageLoading() {
  return <p className="py-10 text-center text-sm text-gray-400">載入中…</p>;
}

export function PageError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4 py-10 text-center">
      <p className="text-gray-700">{errorMessage(error)}</p>
      <div className="flex gap-2">
        {onRetry && (
          <button type="button" className="btn-secondary" onClick={onRetry}>
            重試
          </button>
        )}
        <Link href="/" className="btn-primary">
          回到我的揪團
        </Link>
      </div>
    </div>
  );
}
