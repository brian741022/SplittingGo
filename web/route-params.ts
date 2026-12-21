"use client";

import { useParams } from "next/navigation";

/** 讀取路徑上的數字 id；格式不對回 null */
export function useIdParam(name: string): number | null {
  const params = useParams<Record<string, string>>();
  const raw = params?.[name];
  return raw && /^\d+$/.test(raw) ? Number(raw) : null;
}
