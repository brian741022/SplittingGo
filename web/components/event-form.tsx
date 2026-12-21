"use client";

import { useState, type FormEvent } from "react";
import { useSession } from "../auth";
import { ApiRequestError, errorMessage } from "../errors";
import { MAX_CATEGORIES, validateEventForm, type EventFormValues } from "../event-form";
import { useLoad } from "../hooks";
import type { CategoryNode } from "../types";
import { CategoryPicker } from "./category-picker";
import { Field } from "./field";

/** 建立與編輯活動共用的表單 */
export function EventForm({
  initial,
  submitLabel,
  currencyLocked = false,
  onSubmit,
}: {
  initial: EventFormValues;
  submitLabel: string;
  /** 活動已有帳單時不能改幣別 */
  currencyLocked?: boolean;
  onSubmit: (values: EventFormValues) => Promise<void>;
}) {
  const { api, currencies } = useSession();
  const categories = useLoad(() => api.request<CategoryNode[]>("GET", "/categories"), [api]);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof EventFormValues>(key: K, value: EventFormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const found = validateEventForm(values);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    try {
      await onSubmit(values);
    } catch (error) {
      if (error instanceof ApiRequestError && Object.keys(error.fields).length > 0) setErrors(error.fields);
      setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <Field label="活動名稱" htmlFor="title" required error={errors.title}>
        <input
          id="title"
          className="input"
          value={values.title}
          maxLength={100}
          placeholder="例如：墾丁三天兩夜"
          onChange={(e) => set("title", e.target.value)}
        />
      </Field>

      <Field label="說明" htmlFor="content" error={errors.content}>
        <textarea
          id="content"
          className="input min-h-24"
          value={values.content}
          maxLength={2000}
          onChange={(e) => set("content", e.target.value)}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="開始日期" htmlFor="start_day" error={errors.start_day}>
          <input id="start_day" type="date" className="input" value={values.start_day}
            onChange={(e) => set("start_day", e.target.value)} />
        </Field>
        <Field label="開始時間" htmlFor="start_time" error={errors.start_time}>
          <input id="start_time" type="time" className="input" value={values.start_time}
            onChange={(e) => set("start_time", e.target.value)} />
        </Field>
        <Field label="結束日期" htmlFor="end_day" error={errors.end_day}>
          <input id="end_day" type="date" className="input" value={values.end_day}
            min={values.start_day || undefined} onChange={(e) => set("end_day", e.target.value)} />
        </Field>
        <Field label="結束時間" htmlFor="end_time" error={errors.end_time}>
          <input id="end_time" type="time" className="input" value={values.end_time}
            onChange={(e) => set("end_time", e.target.value)} />
        </Field>
      </div>

      <Field
        label="幣別"
        htmlFor="currency"
        error={errors.currency}
        hint={currencyLocked ? "活動已有帳單，不能更改幣別" : "同一活動的帳單都用這個幣別"}
      >
        <select id="currency" className="input" value={values.currency} disabled={currencyLocked}
          onChange={(e) => set("currency", e.target.value)}>
          {currencies.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}（{c.code}）
            </option>
          ))}
        </select>
      </Field>

      <Field label="分類" error={errors.category_ids} hint={`可複選，最多 ${MAX_CATEGORIES} 個`}>
        {categories.loading ? (
          <p className="text-sm text-gray-400">載入分類中…</p>
        ) : categories.error ? (
          <button type="button" className="text-sm text-line-dark underline" onClick={() => void categories.reload()}>
            分類載入失敗，點這裡重試
          </button>
        ) : (
          <CategoryPicker tree={categories.data ?? []} value={values.category_ids} max={MAX_CATEGORIES}
            onChange={(ids) => set("category_ids", ids)} />
        )}
      </Field>

      {formError && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{formError}</p>}

      <button type="submit" className="btn-primary w-full" disabled={busy}>
        {busy ? "儲存中…" : submitLabel}
      </button>
    </form>
  );
}
