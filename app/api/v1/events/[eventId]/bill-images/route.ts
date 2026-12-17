import { z } from "zod";
import { requireMemberId } from "@/lib/auth";
import { IMAGE_TYPES, createImageUpload, type ImageContentType } from "@/lib/bill-images";
import { requireEventAccess } from "@/lib/events";
import { ApiError, handler, ok } from "@/lib/http";
import { idParams, type RouteContext } from "@/lib/route-params";
import { parseBody } from "@/lib/validation";

const Body = z
  .object({
    content_type: z.enum(Object.keys(IMAGE_TYPES) as [ImageContentType, ...ImageContentType[]], {
      error: "只接受 JPEG、PNG 和 WebP",
    }),
  })
  .strict();

/**
 * POST /api/v1/events/{event_id}/bill-images：取得圖片上傳網址
 * 前端用回傳的 upload_url 與 token 直接上傳到 Supabase Storage，再把 image_path 放進帳單
 */
export const POST = handler<RouteContext<"eventId">>(async (request, context) => {
  const memberId = await requireMemberId(request);
  const { eventId } = await idParams(context, "eventId");
  const access = await requireEventAccess(memberId, eventId);
  if (!access.isPublished) throw new ApiError("EVENT_NOT_PUBLISHED");
  const { content_type } = await parseBody(request, Body);
  return ok(await createImageUpload(eventId, content_type));
});
