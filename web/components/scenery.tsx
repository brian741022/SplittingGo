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

/** App 標誌：公路通往夕陽（與 app/icon.svg 相同） */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <linearGradient id="logo-sky" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#ff7a52" />
          <stop offset="1" stopColor="#ffc46b" />
        </linearGradient>
        <clipPath id="logo-clip">
          <rect width="100" height="100" rx="24" />
        </clipPath>
      </defs>
      <g clipPath="url(#logo-clip)">
        <rect width="100" height="100" fill="url(#logo-sky)" />
        <circle cx="50" cy="45" r="19" fill="#fff6ec" />
        <path d="M0 56l18-10 14 6 18-12 20 12 12-6 18 10z" fill="#e8693f" />
        <rect x="0" y="56" width="100" height="44" fill="#173a4f" />
        <path d="M44 56h12l14 44H30z" fill="#ff6b4a" />
        <path d="M50 60v5M50 71v7M50 85v10" stroke="#fff6ec" strokeWidth={3} strokeLinecap="round" />
      </g>
    </svg>
  );
}
