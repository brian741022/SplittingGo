import "server-only";
import { db } from "./supabase";
import { unwrap } from "./db-error";
import { ApiError } from "./http";
import type { LineProfile } from "./auth";

/** 對外的成員資料。任何端點都不回傳 line_user_id */
export interface Member {
  member_id: number;
  display_name: string;
  picture_url: string | null;
}

const MEMBER_COLUMNS = "member_id, display_name, picture_url";
const DEFAULT_DISPLAY_NAME = "LINE 使用者";

export function toMember(row: { member_id: number; display_name: string; picture_url: string | null }): Member {
  return { member_id: row.member_id, display_name: row.display_name, picture_url: row.picture_url };
}

/** 依 LINE 使用者 ID 新增或更新成員，並同步 LINE 上的名稱與頭像 */
export async function upsertLineMember(profile: LineProfile): Promise<Member> {
  const row = unwrap(
    await db()
      .from("member")
      .upsert(
        {
          line_user_id: profile.sub,
          display_name: profile.name?.trim() || DEFAULT_DISPLAY_NAME,
          picture_url: profile.picture ?? null,
        },
        { onConflict: "line_user_id" },
      )
      .select(MEMBER_COLUMNS)
      .single(),
  );
  if (!row) throw new ApiError("INTERNAL_ERROR");
  return toMember(row);
}

/** 取得成員；token 有效但成員已不存在時視為未登入 */
export async function getMember(memberId: number): Promise<Member> {
  const row = unwrap(await db().from("member").select(MEMBER_COLUMNS).eq("member_id", memberId).maybeSingle());
  if (!row) throw new ApiError("UNAUTHENTICATED");
  return toMember(row);
}
