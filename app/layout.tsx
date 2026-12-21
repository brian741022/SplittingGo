import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AuthProvider } from "@/web/auth";
import "@fontsource/huninn";
import "./globals.css";

export const metadata: Metadata = {
  title: "SplittingGo 揪團分帳",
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
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
