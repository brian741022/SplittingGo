import "server-only";
import { randomUUID } from "node:crypto";
import { ApiError } from "./http";
import { db } from "./supabase";

export const BILL_IMAGE_BUCKET = "bill-images";
/** 讀取帳單時簽發的圖片網址有效秒數 */
export const IMAGE_URL_TTL_SECONDS = 10 * 60;

export const IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

export type ImageContentType = keyof typeof IMAGE_TYPES;

/** 圖片路徑固定為 events/{event_id}/{uuid}.{副檔名} */
const PATH_PATTERN = /^events\/([1-9][0-9]*)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

export function isImagePathFormat(path: string): boolean {
  return PATH_PATTERN.test(path);
}

function storage() {
  return db().storage.from(BILL_IMAGE_BUCKET);
}

/** 產生簽名上傳網址，前端直接上傳到 Supabase Storage */
export async function createImageUpload(eventId: number, contentType: ImageContentType) {
  const path = `events/${eventId}/${randomUUID()}.${IMAGE_TYPES[contentType]}`;
  const { data, error } = await storage().createSignedUploadUrl(path);
  if (error || !data) {
    console.error("[storage] createSignedUploadUrl failed", error);
    throw new ApiError("INTERNAL_ERROR");
  }
  return { image_path: data.path, upload_url: data.signedUrl, token: data.token };
}

/** 確認圖片屬於這個活動且已上傳 */
export async function assertImageUploaded(eventId: number, path: string): Promise<void> {
  const match = PATH_PATTERN.exec(path);
  if (!match || Number(match[1]) !== eventId) {
    throw new ApiError("VALIDATION_ERROR", undefined, { image_path: "圖片不屬於這個活動" });
  }
  const { data, error } = await storage().exists(path);
  if (error && !isNotFound(error)) {
    console.error("[storage] exists failed", error);
    throw new ApiError("INTERNAL_ERROR");
  }
  if (!data) {
    throw new ApiError("VALIDATION_ERROR", undefined, { image_path: "圖片尚未上傳" });
  }
}

function isNotFound(error: unknown): boolean {
  const status = (error as { status?: number; statusCode?: string | number }) ?? {};
  return status.status === 404 || String(status.statusCode) === "404" || String(status.statusCode) === "400";
}

/** 依路徑簽發短效讀取網址；簽發失敗時該張圖片為 null，不影響其他資料 */
export async function signImageUrls(paths: Array<string | null>): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => p !== null))];
  const urls = new Map<string, string>();
  if (unique.length === 0) return urls;
  const { data, error } = await storage().createSignedUrls(unique, IMAGE_URL_TTL_SECONDS);
  if (error || !data) {
    console.error("[storage] createSignedUrls failed", error);
    return urls;
  }
  for (const item of data) {
    if (item.path && item.signedUrl && !item.error) urls.set(item.path, item.signedUrl);
  }
  return urls;
}

/** 刪除不再使用的圖片；失敗只記錄，不影響主要操作 */
export async function removeImage(path: string | null): Promise<void> {
  if (!path) return;
  const { error } = await storage().remove([path]);
  if (error) console.error("[storage] remove failed", error);
}
