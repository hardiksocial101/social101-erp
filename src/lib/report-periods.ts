import { getWeekRange } from "@/lib/week";

/** The start of the week (Monday) or month that contains a date. */
export function periodFor(cadence: string, date: Date) {
  if (cadence === "WEEKLY") return getWeekRange(date).start;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}
