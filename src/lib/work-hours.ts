// Working hours: the shift for each day, and hours worked. Plain functions, usable anywhere.

export type Schedule = { weekdayStart: string; weekdayEnd: string; saturdayStart: string; saturdayEnd: string };

export const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const minutesOf = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

/** The shift on a date-only day, or null on Sunday. */
export function shiftFor(day: Date, schedule: Schedule) {
  const weekday = day.getUTCDay();
  if (weekday === 0) return null;
  return weekday === 6 ? { start: schedule.saturdayStart, end: schedule.saturdayEnd } : { start: schedule.weekdayStart, end: schedule.weekdayEnd };
}

export function shiftMinutes(day: Date, schedule: Schedule) {
  const shift = shiftFor(day, schedule);
  return shift ? Math.max(minutesOf(shift.end) - minutesOf(shift.start), 0) : 0;
}

/** The moment a time of day (HH:MM, India time) falls on a date-only day. */
export function istMoment(day: Date, time: string) {
  return new Date(day.getTime() + (minutesOf(time) - 330) * 60_000);
}

/** Minutes between check-in and check-out; nothing until both are there. */
export function workedMinutes(record: { checkIn: Date | null; checkOut: Date | null }) {
  if (!record.checkIn || !record.checkOut) return 0;
  return Math.max(Math.round((record.checkOut.getTime() - record.checkIn.getTime()) / 60_000), 0);
}

/** "7h", "7h 30m", "45m". */
export function formatHours(minutes: number) {
  const m = Math.max(Math.round(minutes), 0);
  const hours = Math.floor(m / 60);
  const rest = m % 60;
  if (!hours) return `${rest}m`;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}
