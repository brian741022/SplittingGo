const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

/** YYYY-MM-DD → 「12/24（四）」；跨年或不是今年時加上年份 */
export function formatDay(day: string, today: Date = new Date()): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  const prefix = y === today.getFullYear() ? "" : `${y}/`;
  return `${prefix}${m}/${d}（${weekday}）`;
}

/** 活動的日期時間範圍；完全沒填回 null */
export function formatSchedule(
  event: { start_day: string | null; start_time: string | null; end_day: string | null; end_time: string | null },
  today: Date = new Date(),
): string | null {
  const part = (day: string | null, time: string | null) =>
    day ? [formatDay(day, today), time].filter(Boolean).join(" ") : null;
  const start = part(event.start_day, event.start_time);
  let end = part(event.end_day, event.end_time);
  // 同一天只顯示結束時間
  if (end && event.end_day === event.start_day) end = event.end_time;
  if (start && end) return `${start} – ${end}`;
  if (start) return start;
  return end ? `至 ${end}` : null;
}

/** 分類樹攤平成「上層 › 子分類」的清單，供下拉選單使用 */
export function flattenCategories(
  nodes: { category_id: number; name: string; children: { category_id: number; name: string; children: unknown[] }[] }[],
  prefix = "",
): Array<{ category_id: number; label: string }> {
  return nodes.flatMap((node) => {
    const label = prefix ? `${prefix} › ${node.name}` : node.name;
    return [
      { category_id: node.category_id, label },
      ...flattenCategories(node.children as typeof nodes, label),
    ];
  });
}
