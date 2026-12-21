"use client";

import { useRef, useState, type FormEvent } from "react";
import { useSession } from "../auth";
import { buildBillPayload, customSummary, equalPreview, type BillFormValues, type BillPayload } from "../bill-form";
import { ApiRequestError, errorMessage } from "../errors";
import { isAcceptedType, prepareImage, uploadImage } from "../image";
import { formatAmount } from "../money";
import type { Currency, EventMember, ImageUpload } from "../types";
import { Avatar } from "./avatar";
import { Field } from "./field";

type ImageState =
  | { kind: "none" }
  /** 帳單原有的圖片 */
  | { kind: "existing"; path: string; url: string | null }
  /** 新選的圖片，送出時才上傳 */
  | { kind: "new"; file: File; preview: string };

/** 新增與編輯帳單共用的表單 */
export function BillForm({
  eventId,
  currency,
  members,
  initial,
  initialImage,
  submitLabel,
  onSubmit,
}: {
  eventId: number;
  currency: Currency;
  members: EventMember[];
  initial: BillFormValues;
  initialImage: { path: string; url: string | null } | null;
  submitLabel: string;
  onSubmit: (payload: BillPayload) => Promise<void>;
}) {
  const { api } = useSession();
  const [values, setValues] = useState(initial);
  const [image, setImage] = useState<ImageState>(initialImage ? { kind: "existing", ...initialImage } : { kind: "none" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const set = <K extends keyof BillFormValues>(key: K, value: BillFormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));
  const step = currency.decimals ? String(10 ** -currency.decimals) : "1";
  const summary = customSummary(values, currency);
  const preview = equalPreview(values, currency);
  const allIds = members.map((m) => m.member_id);

  function toggleMember(id: number) {
    set("member_ids", values.member_ids.includes(id) ? values.member_ids.filter((m) => m !== id) : [...values.member_ids, id]);
  }

  function pickImage(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setErrors((e) => ({ ...e, image_path: "請選擇圖片檔" }));
      return;
    }
    setErrors(({ image_path: _, ...rest }) => rest);
    if (image.kind === "new") URL.revokeObjectURL(image.preview);
    setImage({ kind: "new", file, preview: URL.createObjectURL(file) });
  }

  async function resolveImagePath(): Promise<string | null> {
    if (image.kind === "none") return null;
    if (image.kind === "existing") return image.path;
    setBusy("上傳圖片中…");
    const blob = await prepareImage(image.file);
    const contentType = isAcceptedType(blob.type) ? blob.type : "image/jpeg";
    const upload = await api.request<ImageUpload>("POST", `/events/${eventId}/bill-images`, {
      body: { content_type: contentType },
    });
    await uploadImage(upload, blob);
    // 上傳成功後改成已上傳狀態，送出失敗重試時不用再傳一次
    setImage({ kind: "existing", path: upload.image_path, url: image.preview });
    return upload.image_path;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const check = buildBillPayload(values, currency, null);
    setErrors(check.errors);
    if (!check.payload) return;
    try {
      const imagePath = await resolveImagePath();
      setBusy("儲存中…");
      await onSubmit({ ...check.payload, image_path: imagePath });
    } catch (error) {
      if (error instanceof ApiRequestError) {
        if (Object.keys(error.fields).length > 0) setErrors(error.fields);
        setFormError(errorMessage(error));
      } else {
        setFormError(error instanceof Error ? error.message : errorMessage(error));
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <Field label="帳單名稱" htmlFor="title" required error={errors.title}>
        <input id="title" className="input" value={values.title} maxLength={100} placeholder="例如：午餐"
          onChange={(e) => set("title", e.target.value)} />
      </Field>

      <Field label={`金額（${currency.code}）`} htmlFor="total" required error={errors.total}>
        <input id="total" className="input text-lg tabular-nums" inputMode={currency.decimals ? "decimal" : "numeric"}
          type="number" min="0" step={step} value={values.total} placeholder="0"
          onChange={(e) => set("total", e.target.value)} />
      </Field>

      <Field label="付款人" htmlFor="payer" error={errors.payer_id}>
        <select id="payer" className="input" value={values.payer_id}
          onChange={(e) => set("payer_id", Number(e.target.value))}>
          {members.map((m) => (
            <option key={m.member_id} value={m.member_id}>
              {m.display_name}
            </option>
          ))}
        </select>
      </Field>

      <Field label="分攤方式" error={errors.split ?? errors.shares ?? errors["split.member_ids"]}>
        <div className="flex rounded-xl bg-gray-200 p-1" role="tablist">
          {(
            [
              ["equal", "均分"],
              ["custom", "自訂金額"],
            ] as const
          ).map(([mode, label]) => (
            <button key={mode} type="button" role="tab" aria-selected={values.mode === mode} onClick={() => set("mode", mode)}
              className={`flex-1 rounded-lg py-2 text-sm font-medium ${values.mode === mode ? "bg-white shadow-sm" : "text-gray-600"}`}>
              {label}
            </button>
          ))}
        </div>

        {values.mode === "equal" ? (
          <div className="card space-y-1 p-2">
            <div className="flex items-center justify-between px-2 py-1 text-sm">
              <span className="text-gray-500">{preview ? `每人約 ${preview}，實際以結算為準` : "勾選分攤的人"}</span>
              <button type="button" className="text-line-dark"
                onClick={() => set("member_ids", values.member_ids.length === allIds.length ? [] : allIds)}>
                {values.member_ids.length === allIds.length ? "全不選" : "全選"}
              </button>
            </div>
            {members.map((m) => (
              <label key={m.member_id} className="flex items-center gap-3 rounded-lg px-2 py-2 active:bg-gray-50">
                <input type="checkbox" className="size-5 accent-line" checked={values.member_ids.includes(m.member_id)}
                  onChange={() => toggleMember(m.member_id)} />
                <Avatar member={m} size="sm" />
                <span className="flex-1 truncate">{m.display_name}</span>
              </label>
            ))}
          </div>
        ) : (
          <div className="card space-y-1 p-2">
            {members.map((m) => (
              <label key={m.member_id} className="flex items-center gap-3 px-2 py-1.5">
                <Avatar member={m} size="sm" />
                <span className="flex-1 truncate">{m.display_name}</span>
                <input className="input w-28 py-1.5 text-right tabular-nums" type="number" min="0" step={step}
                  inputMode={currency.decimals ? "decimal" : "numeric"} placeholder="0" aria-label={`${m.display_name} 分攤金額`}
                  value={values.charges[m.member_id] ?? ""}
                  onChange={(e) => set("charges", { ...values.charges, [m.member_id]: e.target.value })} />
              </label>
            ))}
            <p className={`px-2 pt-1 text-right text-sm ${summary.diff === 0 ? "text-line-dark" : "text-gray-500"}`}>
              合計 {formatAmount(summary.sum, currency)}
              {summary.diff !== null && summary.diff !== 0 &&
                `，${summary.diff > 0 ? "還差" : "多了"} ${formatAmount(Math.abs(summary.diff), currency)}`}
              {summary.diff === 0 && "，金額正確"}
            </p>
          </div>
        )}
      </Field>

      <Field label="說明" htmlFor="content" error={errors.content}>
        <textarea id="content" className="input min-h-20" value={values.content} maxLength={2000}
          onChange={(e) => set("content", e.target.value)} />
      </Field>

      <Field label="照片" error={errors.image_path} hint="JPEG、PNG 或 WebP，大圖會自動壓縮">
        <input ref={fileInput} type="file" accept="image/*" className="hidden"
          onChange={(e) => {
            pickImage(e.target.files?.[0]);
            e.target.value = "";
          }} />
        {image.kind === "none" ? (
          <button type="button" className="btn-secondary w-full" onClick={() => fileInput.current?.click()}>
            加入收據或照片
          </button>
        ) : (
          <div className="flex items-center gap-3">
            {(image.kind === "new" ? image.preview : image.url) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image.kind === "new" ? image.preview : image.url!} alt="帳單照片"
                className="size-20 rounded-xl object-cover" />
            ) : (
              <span className="flex size-20 items-center justify-center rounded-xl bg-gray-100 text-xs text-gray-400">已附圖</span>
            )}
            <div className="flex flex-col gap-1 text-sm">
              <button type="button" className="text-line-dark" onClick={() => fileInput.current?.click()}>
                更換
              </button>
              <button type="button" className="text-red-600" onClick={() => setImage({ kind: "none" })}>
                移除
              </button>
            </div>
          </div>
        )}
      </Field>

      {formError && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{formError}</p>}

      <button type="submit" className="btn-primary w-full" disabled={busy !== null}>
        {busy ?? submitLabel}
      </button>
    </form>
  );
}
