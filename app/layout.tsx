import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource/huninn";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://sg.fasteering.com"),
  title: "揪團分帳 SplittingGo｜揪人出去玩，帳交給我們算",
  description: "在 LINE 裡揪團記帳、自動算出誰該轉給誰",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ff6b4a",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-Hant">
      <body className="min-h-dvh">
        {children}
      </body>
    </html>
  );
}
