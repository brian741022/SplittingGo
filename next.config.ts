import type { NextConfig } from "next";

/** App 從根目錄搬到 /games 之前的舊網址，導到新位置（查詢字串會保留） */
const legacyAppPaths = ["/events/:path*", "/bills/:path*", "/join", "/help"];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async redirects() {
    return [
      // LINE 還用舊的 Endpoint URL 開啟時（帶 liff.state），直接進 App 而不是官網
      { source: "/", has: [{ type: "query", key: "liff.state" }], destination: "/games", permanent: false },
      ...legacyAppPaths.map((source) => ({ source, destination: `/games${source}`, permanent: false })),
    ];
  },
};

export default nextConfig;
