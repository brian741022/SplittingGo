/** 夕陽公路風格的裝飾圖形 */

/** 兩層山景，底層顏色與頁面米色底相同，讓封面自然接到內容 */
export function Mountains({ className, base = "var(--color-sand)" }: { className?: string; base?: string }) {
  return (
    <svg viewBox="0 0 390 64" preserveAspectRatio="none" className={className} aria-hidden>
      <path d="M0 64V34l60-24 50 20 70-30 80 36 50-18 80 30v16z" fill="#fff" opacity=".3" />
      <path d="M0 64V46c50-10 90-10 140 0s100 10 150 0 70-6 100-3v21z" fill={base} />
    </svg>
  );
}

/** 首頁橫幅用的山景（不接底色） */
export function Ridges({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 390 80" preserveAspectRatio="none" className={className} aria-hidden>
      <path d="M0 80V48l60-30 50 26 70-40 80 46 50-22 80 40v12z" fill="#fff" opacity=".35" />
      <path d="M0 80V62l90-22 80 26 90-30 130 30v14z" fill="#fff" opacity=".6" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <circle cx="12" cy="12" r="11" fill="var(--color-brand)" />
      <path d="M5 16l4-5 3 3 3-5 4 7z" fill="#fff" />
    </svg>
  );
}
