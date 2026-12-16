// 未定義的 /api/v1 路徑統一回傳 JSON 格式的 404
const notFound = () =>
  Response.json({ error: { code: "NOT_FOUND", message: "Endpoint not found" } }, { status: 404 });

export const GET = notFound;
export const POST = notFound;
export const PUT = notFound;
export const PATCH = notFound;
export const DELETE = notFound;
