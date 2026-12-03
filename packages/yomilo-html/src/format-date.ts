const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"] as const;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2}))?$/;

export function formatDateJa(iso: string): string {
  const match = ISO_DATE_RE.exec(iso);
  if (!match) {
    return iso;
  }
  const [, year, month, day] = match;
  const weekday =
    WEEKDAYS[new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))).getUTCDay()];
  return `${year}/${month}/${day}(${weekday})`;
}

export function formatDateShortJa(iso: string): string {
  const match = ISO_DATE_RE.exec(iso);
  if (!match) {
    return iso;
  }
  const [, year, month, day] = match;
  return `${year}/${month}/${day}`;
}
