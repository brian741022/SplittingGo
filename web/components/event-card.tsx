import Link from "next/link";
import { formatSchedule } from "../format";
import type { EventItem } from "../types";

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/** 揪團卡片：做成登機證，右側票根顯示出發日 */
export function EventCard({ event }: { event: EventItem }) {
  const schedule = formatSchedule(event);
  const [year, month, day] = event.start_day?.split("-").map(Number) ?? [];
  return (
    <Link href={`/games/events/${event.event_id}`}
      className="card flex p-0 transition active:scale-[0.99]">
      <div className="min-w-0 flex-1 space-y-1.5 px-4 py-3.5">
        <div className="flex flex-wrap gap-1.5">
          {!event.is_published && <span className="badge bg-sand text-muted">草稿</span>}
          {event.is_host && <span className="badge bg-brand-light text-brand-dark">主揪</span>}
        </div>
        <h2 className="font-display text-lg break-words">{event.title}</h2>
        <p className="flex flex-wrap gap-x-3 text-[13px] text-muted">
          {schedule && <span>{schedule}</span>}
          <span>{event.member_count} 人</span>
          <span>{event.currency}</span>
        </p>
      </div>
      <div className="ticket-stub">
        {month && day ? (
          <>
            <span className="text-xs text-muted">{MONTHS[month - 1]}</span>
            <span className="font-display text-3xl leading-tight text-brand">{String(day).padStart(2, "0")}</span>
            {year !== new Date().getFullYear() && <span className="text-xs text-muted">{year}</span>}
          </>
        ) : (
          <span className="px-2 text-center text-xs text-muted">日期<br />未定</span>
        )}
      </div>
    </Link>
  );
}
