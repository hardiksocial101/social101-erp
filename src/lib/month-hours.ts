import "server-only";

import { leaveDays } from "@/lib/availability";
import { monthKey, monthRange } from "@/lib/content";
import { dateOnly } from "@/lib/date";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { formatHours, shiftMinutes, workedMinutes } from "@/lib/work-hours";

const DAY = 86_400_000;

export type MonthHours = {
  worked: number; // minutes, from days with both check-in and check-out
  target: number; // minutes expected: each working day's shift, leaving out Sundays, holidays, approved leave and days before joining
  remaining: number;
  daysLeft: number; // working days from today to the month's end, today included
};

/** Each person's hours for a month (YYYY-MM). */
export async function monthHours(employeeIds: string[], key = monthKey(dateOnly())) {
  const { start, end } = monthRange(key);
  const last = new Date(end.getTime() - DAY);
  const today = dateOnly();
  const [settings, people, records, holidays, leave] = await Promise.all([
    getSettings(),
    prisma.employee.findMany({ where: { id: { in: employeeIds } }, select: { id: true, dateOfJoining: true, dateOfExit: true } }),
    prisma.attendanceRecord.findMany({ where: { employeeId: { in: employeeIds }, date: { gte: start, lt: end } }, select: { employeeId: true, checkIn: true, checkOut: true } }),
    prisma.holiday.findMany({ where: { date: { gte: start, lt: end }, isOptional: false }, select: { date: true } }),
    leaveDays(employeeIds, start, last),
  ]);
  const holidayTimes = new Set(holidays.map((h) => h.date.getTime()));

  const result = new Map<string, MonthHours>();
  for (const person of people) {
    const joined = dateOnly(person.dateOfJoining).getTime();
    const left = person.dateOfExit ? dateOnly(person.dateOfExit).getTime() : Infinity;
    let target = 0;
    let daysLeft = 0;
    for (let t = start.getTime(); t < end.getTime(); t += DAY) {
      const minutes = shiftMinutes(new Date(t), settings);
      if (!minutes || holidayTimes.has(t) || t < joined || t > left || leave.get(person.id)?.has(t)) continue;
      target += minutes;
      if (t >= today.getTime()) daysLeft++;
    }
    const worked = records.filter((r) => r.employeeId === person.id).reduce((sum, r) => sum + workedMinutes(r), 0);
    result.set(person.id, { worked, target, remaining: Math.max(target - worked, 0), daysLeft });
  }
  return result;
}

/**
 * Seven days before the month ends, tells each person how many hours they still need that month.
 * There is no scheduler, so it goes out with the first activity on or after that day, once a month.
 */
export async function sendHoursReminders() {
  const today = dateOnly();
  const key = monthKey(today);
  const { end } = monthRange(key);
  if (today.getTime() < end.getTime() - 8 * DAY) return; // the last day is end - 1 day; a week before it
  const claim = await prisma.companySettings.updateMany({
    where: { id: "singleton", OR: [{ lastHoursReminder: null }, { lastHoursReminder: { not: key } }] },
    data: { lastHoursReminder: key },
  });
  if (!claim.count) return;

  // Admins set the rules; everyone else has an hours target.
  const people = await prisma.employee.findMany({ where: { status: { not: "EXITED" }, user: { status: "ACTIVE", role: { not: "ADMIN" } } }, select: { id: true } });
  const hours = await monthHours(people.map((p) => p.id), key);
  const month = today.toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });
  for (const [employeeId, h] of hours) {
    if (h.remaining <= 0) continue;
    const perDay = h.daysLeft ? ` That's about ${formatHours(h.remaining / h.daysLeft)} a day over the ${h.daysLeft} working days left.` : "";
    await notify([employeeId], {
      type: "ATTENDANCE",
      title: `${formatHours(h.remaining)} of working hours still pending for ${month}`,
      body: `You've worked ${formatHours(h.worked)} of ${formatHours(h.target)} this month.${perDay}`,
      link: "/attendance",
    });
  }
}
