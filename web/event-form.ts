import type { EventItem } from "./types";

/** 活動表單的值（全部用字串，空字串代表沒填） */
export interface EventFormValues {
  title: string;
  content: string;
  start_day: string;
  start_time: string;
  end_day: string;
  end_time: string;
  currency: string;
  category_ids: number[];
}

export type EventPayload = {
  title: string;
  content: string | null;
  start_day: string | null;
  start_time: string | null;
  end_day: string | null;
  end_time: string | null;
  currency: string;
  category_ids: number[];
};

export const MAX_CATEGORIES = 20;

export function emptyEventForm(defaultCurrency = "TWD"): EventFormValues {
  return {
    title: "",
    content: "",
    start_day: "",
    start_time: "",
    end_day: "",
    end_time: "",
    currency: defaultCurrency,
    category_ids: [],
  };
}

export function eventToForm(event: EventItem): EventFormValues {
  return {
    title: event.title,
    content: event.content ?? "",
    start_day: event.start_day ?? "",
    start_time: event.start_time ?? "",
    end_day: event.end_day ?? "",
    end_time: event.end_time ?? "",
    currency: event.currency,
    category_ids: [...event.category_ids],
  };
}

/** 與 API 相同的檢查，送出前先提示；回傳欄位 → 錯誤說明 */
export function validateEventForm(values: EventFormValues): Record<string, string> {
  const errors: Record<string, string> = {};
  const title = values.title.trim();
  if (!title) errors.title = "請輸入活動名稱";
  else if (Array.from(title).length > 100) errors.title = "活動名稱最多 100 字";
  if (values.content.length > 2000) errors.content = "說明最多 2000 字";
  if (values.start_time && !values.start_day) errors.start_day = "有開始時間就要有開始日期";
  if (values.end_time && !values.end_day) errors.end_day = "有結束時間就要有結束日期";
  if (values.start_day && values.end_day) {
    const start = `${values.start_day}T${values.start_time || "00:00"}`;
    const end = `${values.end_day}T${values.end_time || "00:00"}`;
    if (end < start) errors.end_day = "結束不可早於開始";
  }
  if (values.category_ids.length > MAX_CATEGORIES) errors.category_ids = `分類最多選 ${MAX_CATEGORIES} 個`;
  return errors;
}

export function toEventPayload(values: EventFormValues): EventPayload {
  const orNull = (v: string) => (v.trim() ? v.trim() : null);
  return {
    title: values.title.trim(),
    content: values.content.trim() ? values.content : null,
    start_day: orNull(values.start_day),
    start_time: orNull(values.start_time),
    end_day: orNull(values.end_day),
    end_time: orNull(values.end_time),
    currency: values.currency,
    category_ids: values.category_ids,
  };
}

/** PATCH 只送有改的欄位；沒有改動回傳空物件 */
export function diffEventPayload(before: EventItem, values: EventFormValues): Partial<EventPayload> {
  const next = toEventPayload(values);
  const prev = toEventPayload(eventToForm(before));
  const changed: Partial<EventPayload> = {};
  for (const key of Object.keys(next) as Array<keyof EventPayload>) {
    const a = prev[key];
    const b = next[key];
    const same =
      Array.isArray(a) && Array.isArray(b)
        ? a.length === b.length && [...a].sort().every((v, i) => v === [...b].sort()[i])
        : a === b;
    if (!same) (changed as Record<string, unknown>)[key] = b;
  }
  return changed;
}
