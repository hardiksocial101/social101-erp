import { dateOnly } from "@/lib/date";

/** Returns the Monday–Saturday work week containing `date` (both normalized to UTC midnight). */
export function getWeekRange(date: Date = new Date()) {
  const d = dateOnly(date);
  const day = d.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const offsetFromMonday = (day + 6) % 7;

  const start = new Date(d);
  start.setUTCDate(start.getUTCDate() - offsetFromMonday);

  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 5); // Saturday

  return { start, end };
}

/** Mon–Sat is a workday; Sunday is off. */
export function isWorkday(date: Date) {
  return date.getUTCDay() !== 0;
}
