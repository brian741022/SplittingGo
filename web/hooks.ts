"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ListPage } from "./types";

/** 載入一筆資料；deps 改變時重新載入 */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const loadRef = useRef(load);
  loadRef.current = load;

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await loadRef.current());
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, error, loading, reload, setData };
}

/** cursor 分頁列表：第一頁自動載入，loadMore 載入下一頁 */
export function usePagedList<T>(loadPage: (cursor: string | null) => Promise<ListPage<T>>, deps: unknown[]) {
  const [items, setItems] = useState<T[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const loadRef = useRef(loadPage);
  loadRef.current = loadPage;
  /** deps 改變後，舊的請求結果要丟掉 */
  const generation = useRef(0);

  const fetchPage = useCallback(async (from: string | null, reset: boolean) => {
    const gen = generation.current;
    setLoading(true);
    setError(null);
    try {
      const page = await loadRef.current(from);
      if (gen !== generation.current) return;
      setItems((prev) => (reset ? page.data : [...prev, ...page.data]));
      setCursor(page.next_cursor);
      setDone(page.next_cursor === null);
    } catch (e) {
      if (gen === generation.current) setError(e);
    } finally {
      if (gen === generation.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    generation.current += 1;
    setItems([]);
    setCursor(null);
    setDone(false);
    void fetchPage(null, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const loadMore = useCallback(() => {
    // cursor 為 null 代表第一頁還沒回來，由 useEffect 負責載入
    if (!loading && !done && !error && cursor !== null) void fetchPage(cursor, false);
  }, [loading, done, error, cursor, fetchPage]);

  const retry = useCallback(() => void fetchPage(items.length ? cursor : null, items.length === 0), [
    fetchPage,
    cursor,
    items.length,
  ]);

  return { items, loading, done, error, loadMore, retry };
}

/** 一次取回全部頁的列表（成員名單這類數量有限的資料） */
export async function loadAll<T>(loadPage: (cursor: string | null) => Promise<ListPage<T>>): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 50; i++) {
    const page: ListPage<T> = await loadPage(cursor);
    items.push(...page.data);
    if (!page.next_cursor) break;
    cursor = page.next_cursor;
  }
  return items;
}
