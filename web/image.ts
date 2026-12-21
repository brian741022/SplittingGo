import type { ImageUpload } from "./types";

export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
/** 超過這個大小或格式不支援時，先在瀏覽器壓縮成 JPEG */
const COMPRESS_OVER_BYTES = 1.5 * 1024 * 1024;
const MAX_DIMENSION = 2048;

export function isAcceptedType(type: string): type is (typeof ACCEPTED_IMAGE_TYPES)[number] {
  return (ACCEPTED_IMAGE_TYPES as readonly string[]).includes(type);
}

/** 需要壓縮的圖片縮到最長邊 2048px 的 JPEG；無法解碼時丟出錯誤 */
export async function prepareImage(file: File): Promise<Blob> {
  if (isAcceptedType(file.type) && file.size <= COMPRESS_OVER_BYTES) return file;
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("無法讀取這張圖片，請改用 JPEG、PNG 或 WebP");
  });
  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("圖片處理失敗，請換一張試試");
  if (blob.size > MAX_IMAGE_BYTES) throw new Error("圖片太大，請選 5 MB 以下的圖片");
  return blob;
}

/** 直接上傳到 Supabase Storage 的簽名網址（不經過 API） */
export async function uploadImage(upload: ImageUpload, blob: Blob): Promise<void> {
  const response = await fetch(upload.upload_url, {
    method: "PUT",
    headers: { "Content-Type": blob.type, "x-upsert": "false", "cache-control": "max-age=3600" },
    body: blob,
  });
  if (!response.ok) throw new Error("圖片上傳失敗，請再試一次");
}
