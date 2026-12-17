import { ApiError, errorResponse } from "@/lib/http";

// 未定義的 /api/v1 路徑統一回傳 JSON 格式的 404
const notFound = async () => errorResponse(new ApiError("NOT_FOUND", "端點不存在"));

export const GET = notFound;
export const POST = notFound;
export const PUT = notFound;
export const PATCH = notFound;
export const DELETE = notFound;
