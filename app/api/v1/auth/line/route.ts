import { z } from "zod";
import { ACCESS_TOKEN_TTL_SECONDS, signAccessToken, verifyLineIdToken } from "@/lib/auth";
import { handler, ok } from "@/lib/http";
import { upsertLineMember } from "@/lib/members";
import { parseBody } from "@/lib/validation";

const Body = z.object({
  id_token: z.string().min(1, "必填").max(4096),
});

/** POST /api/v1/auth/line：用 LINE ID token 登入或註冊 */
export const POST = handler(async (request) => {
  const { id_token } = await parseBody(request, Body);
  const profile = await verifyLineIdToken(id_token);
  const member = await upsertLineMember(profile);
  const accessToken = await signAccessToken(member.member_id);
  return ok({ access_token: accessToken, expires_in: ACCESS_TOKEN_TTL_SECONDS, member });
});
