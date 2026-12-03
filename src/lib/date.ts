// The business operates in India; "today" always means the IST calendar day,
// independent of whatever timezone the Node process itself happens to run in.
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Normalizes a Date to UTC midnight of its IST calendar day — used as the unique key
 * for date-only records (attendance, todos, reports, etc). UTC-midnight storage matches
 * how `new Date("YYYY-MM-DD")` parses date-only strings from seed data and
 * <input type="date"> forms, which are already UTC-midnight-aligned and pass through
 * this function unchanged.
 */
export function dateOnly(d: Date = new Date()) {
  const shifted = new Date(d.getTime() + IST_OFFSET_MS);
  shifted.setUTCHours(0, 0, 0, 0);
  return shifted;
}

export function formatDate(d: Date) {
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

// Real instants (check-in, comment time) are shown in IST, not the server's timezone.
export function formatTime(d: Date | null | undefined) {
  if (!d) return "—";
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

export function formatDateTime(d: Date) {
  return d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
}
