import "server-only";

import { monthKey, monthRange } from "@/lib/content";
import { dateOnly } from "@/lib/date";
import { leaveLedger } from "@/lib/leave-ledger";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { PENALTY_NOTE } from "@/lib/weekly-penalty";
import { formatHours, shiftMinutes, workedMinutes } from "@/lib/work-hours";

const DAY = 86_400_000;

// Pay follows hours. Each working day has a target, its shift; Sundays and holidays have none.
// Paid hours are the hours worked, plus each paid day of leave (credited at that day's shift),
// minus one day's shift for each missed weekly report. Pay is the share of the month's target
// that was met, never more than all of it. See leave-ledger.ts for which leave is paid.

export type MonthHours = {
  worked: number; // minutes, from days with both check-in and check-out
  leave: number; // minutes credited for paid leave
  penalty: number; // minutes taken off for missed weekly reports
  paid: number; // worked + leave - penalty
  target: number; // minutes expected of this person: working days while employed
  monthTarget: number; // minutes in all the month's working days, for pay
  remaining: number;
  daysLeft: number; // working days from today to the month's end, not on leave, today included
  unpaidLeaveDays: number;
  share: number; // of the month's pay earned, 0 to 1
};

/** Each person's hours for a month (YYYY-MM). */
export async function monthHours(employeeIds: string[], key = monthKey(dateOnly())) {
  const { start, end } = monthRange(key);
  const today = dateOnly();
  const [settings, people, records, holidays, ledger] = await Promise.all([
    getSettings(),
    prisma.employee.findMany({ where: { id: { in: employeeIds } }, select: { id: true, dateOfJoining: true, dateOfExit: true } }),
    prisma.attendanceRecord.findMany({ where: { employeeId: { in: employeeIds }, date: { gte: start, lt: end } }, select: { employeeId: true, date: true, checkIn: true, checkOut: true, notes: true } }),
    prisma.holiday.findMany({ where: { date: { gte: start, lt: end }, isOptional: false }, select: { date: true } }),
    leaveLedger(employeeIds, key),
  ]);
  const holidayTimes = new Set(holidays.map((h) => h.date.getTime()));

  const result = new Map<string, MonthHours>();
  for (const person of people) {
    const joined = dateOnly(person.dateOfJoining).getTime();
    const left = person.dateOfExit ? dateOnly(person.dateOfExit).getTime() : Infinity;
    const leaveDays = [...(ledger.get(person.id)?.values() ?? [])].flatMap((t) => t.days);
    const onLeave = new Set(leaveDays.map((d) => d.date));
    const leave = leaveDays.reduce((sum, d) => sum + d.paid * shiftMinutes(new Date(d.date), settings), 0);
    const unpaidLeaveDays = leaveDays.reduce((sum, d) => sum + (1 - d.paid), 0);

    let target = 0;
    let monthTarget = 0;
    let daysLeft = 0;
    for (let t = start.getTime(); t < end.getTime(); t += DAY) {
      const minutes = holidayTimes.has(t) ? 0 : shiftMinutes(new Date(t), settings);
      if (!minutes) continue;
      monthTarget += minutes;
      if (t < joined || t > left) continue;
      target += minutes;
      if (t >= today.getTime() && !onLeave.has(t)) daysLeft++;
    }

    const mine = records.filter((r) => r.employeeId === person.id);
    const worked = mine.reduce((sum, r) => sum + workedMinutes(r), 0);
    const penalty = mine.filter((r) => r.notes?.includes(PENALTY_NOTE)).reduce((sum, r) => sum + shiftMinutes(r.date, settings), 0);
    const paid = Math.max(worked + leave - penalty, 0);
    result.set(person.id, {
      worked,
      leave,
      penalty,
      paid,
      target,
      monthTarget,
      remaining: Math.max(target - paid, 0),
      daysLeft,
      unpaidLeaveDays,
      share: monthTarget ? Math.min(paid / monthTarget, 1) : 1,
    });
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
      body: `You have ${formatHours(h.paid)} of ${formatHours(h.target)} this month.${perDay}`,
      link: "/attendance",
    });
  }
}
