/** 全畫面的載入中與錯誤畫面 */

export function LoadingScreen({ label = "載入中…" }: { label?: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 text-gray-500" role="status">
      <span className="size-8 animate-spin rounded-full border-4 border-line-light border-t-line" aria-hidden />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function ErrorScreen({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-8 text-center">
      <p className="text-gray-700">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-primary">
          重試
        </button>
      )}
    </div>
  );
}
