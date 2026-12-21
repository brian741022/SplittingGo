import Link from "next/link";
import { formatSchedule } from "../format";
import type { EventItem } from "../types";

export function EventCard({ event }: { event: EventItem }) {
  const schedule = formatSchedule(event);
  return (
    <Link href={`/events/${event.event_id}`} className="card block space-y-1.5 active:bg-gray-50">
      <div className="flex items-start gap-2">
        <h2 className="flex-1 font-semibold break-words">{event.title}</h2>
        {!event.is_published && <span className="badge bg-amber-100 text-amber-800">草稿</span>}
        {event.is_host && <span className="badge bg-line-light text-line-dark">主揪</span>}
      </div>
      <p className="flex flex-wrap gap-x-3 text-sm text-gray-500">
        {schedule && <span>{schedule}</span>}
        <span>{event.member_count} 人</span>
        <span>{event.currency}</span>
      </p>
    </Link>
  );
}
