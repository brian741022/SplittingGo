import "server-only";
import { unwrap } from "./db-error";
import { ApiError, isoUtc } from "./http";
import { db } from "./supabase";

export interface EventMemberRow {
  member_id: number;
  display_name: string;
  picture_url: string | null;
  is_host: boolean;
  join_time: string;
}

export function toEventMember(row: EventMemberRow) {
  return {
    member_id: row.member_id,
    display_name: row.display_name,
    picture_url: row.picture_url,
    is_host: row.is_host,
    join_time: isoUtc(row.join_time),
  };
}

export async function getEventMember(eventId: number, memberId: number) {
  const rows = unwrap(
    await db().rpc("get_event_member", { p_event_id: eventId, p_member_id: memberId }),
  ) as EventMemberRow[] | null;
  const row = rows?.[0];
  if (!row) throw new ApiError("NOT_FOUND");
  return toEventMember(row);
}
