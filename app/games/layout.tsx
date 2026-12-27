import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AuthProvider } from "@/web/auth";

export const metadata: Metadata = {
  title: "SplittingGo 揪團分帳",
  robots: { index: false },
};

/** App 本體（LIFF 開啟），登入只在這一層處理，官網不會載入 LIFF */
export default function GamesLayout({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}
