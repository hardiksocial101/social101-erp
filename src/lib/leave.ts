import { dateOnly } from "@/lib/date";
import { isWorkday } from "@/lib/week";

/** Counts workdays (Mon-Sat) between two dates, inclusive. Doesn't yet exclude company holidays. */
export function countLeaveDays(start: Date, end: Date) {
  let days = 0;
  const cursor = dateOnly(start);
  const last = dateOnly(end);

  while (cursor <= last) {
    if (isWorkday(cursor)) days++;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}
