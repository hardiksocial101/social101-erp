import "server-only";

import { monthKey, monthRange, shiftMonth } from "@/lib/content";
import { dateOnly } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { shiftMinutes } from "@/lib/work-hours";

const DAY = 86_400_000;

// Leave is given every month: each person gets their allowance of each paid leave type (one
// Casual and one Sick day as standard). Unused days carry over to the next month. Leave taken
// beyond what is available is allowed, but those days are unpaid.

/**
 * The first month of monthly leave and of pay by hours. Unless an admin chose one, it is the month
 * after these rules were first used, so a month already under way keeps the old rules.
 */
export async function leaveStartMonth() {
  const settings = await getSettings();
  if (settings.leaveFrom) return settings.leaveFrom;
  const next = shiftMonth(monthKey(dateOnly()), 1);
  await prisma.companySettings.updateMany({ where: { id: "singleton", leaveFrom: null }, data: { leaveFrom: next } });
  return (await prisma.companySettings.findUniqueOrThrow({ where: { id: "singleton" }, select: { leaveFrom: true } })).leaveFrom ?? next;
}

/** Monthly paid days of each leave type for each person: their own figure, or the type's standard one. */
export async function leaveAllowances(employeeIds: string[]) {
  const [types, own] = await Promise.all([
    prisma.leaveType.findMany({ select: { id: true, monthlyDays: true, isPaid: true } }),
    prisma.leaveAllowance.findMany({ where: { employeeId: { in: employeeIds } } }),
  ]);
  return new Map(
    employeeIds.map((id) => [
      id,
      new Map(types.map((t) => [t.id, t.isPaid ? (own.find((a) => a.employeeId === id && a.leaveTypeId === t.id)?.monthlyDays ?? t.monthlyDays) : 0])),
    ])
  );
}

export type TypeMonth = {
  available: number; // carried over plus this month's allowance
  carried: number;
  days: { date: number; paid: number }[]; // working days of leave this month, each paid 0 to 1
  left: number; // available minus what was used this month
  pending: number; // days asked for this month and not yet decided
};

/**
 * Each person's leave for a month (YYYY-MM), by leave type: what was available, which days were
 * taken and how much of each is paid, and what is left to carry over.
 */
export async function leaveLedger(employeeIds: string[], key = monthKey(dateOnly())) {
  const [settings, firstMonth, allowances, people, types] = await Promise.all([
    getSettings(),
    leaveStartMonth(),
    leaveAllowances(employeeIds),
    prisma.employee.findMany({ where: { id: { in: employeeIds } }, select: { id: true, dateOfJoining: true } }),
    prisma.leaveType.findMany({ select: { id: true, isPaid: true } }),
  ]);
  const from = monthRange(firstMonth < key ? firstMonth : key).start; // months before key are needed for carry-over
  const until = monthRange(key).end;
  const [holidays, requests] = await Promise.all([
    prisma.holiday.findMany({ where: { date: { gte: from, lt: until }, isOptional: false }, select: { date: true } }),
    prisma.leaveRequest.findMany({
      where: { employeeId: { in: employeeIds }, status: { in: ["APPROVED", "PENDING"] }, startDate: { lt: until }, endDate: { gte: from } },
      select: { employeeId: true, leaveTypeId: true, startDate: true, endDate: true, status: true },
    }),
  ]);
  const holidayTimes = new Set(holidays.map((h) => h.date.getTime()));

  // Working days of each request, by person, type and month.
  const taken = new Map<string, { date: number; pending: boolean }[]>();
  for (const r of requests) {
    for (let t = Math.max(r.startDate.getTime(), from.getTime()); t <= r.endDate.getTime() && t < until.getTime(); t += DAY) {
      if (!shiftMinutes(new Date(t), settings) || holidayTimes.has(t)) continue;
      const slot = `${r.employeeId}|${r.leaveTypeId}|${monthKey(new Date(t))}`;
      const list = taken.get(slot) ?? [];
      if (!list.some((d) => d.date === t)) list.push({ date: t, pending: r.status === "PENDING" });
      taken.set(slot, list.sort((a, b) => a.date - b.date));
    }
  }

  const result = new Map<string, Map<string, TypeMonth>>();
  for (const person of people) {
    const joinedMonth = monthKey(dateOnly(person.dateOfJoining));
    const byType = new Map<string, TypeMonth>();
    const begins = joinedMonth > firstMonth ? joinedMonth : firstMonth;
    for (const [typeId, allowance] of allowances.get(person.id) ?? []) {
      if (key < begins) {
        // Before monthly leave began: the old rule, where a paid leave type is paid in full.
        const list = taken.get(`${person.id}|${typeId}|${key}`) ?? [];
        const paid = types.find((t) => t.id === typeId)?.isPaid ? 1 : 0;
        byType.set(typeId, { available: 0, carried: 0, days: list.filter((d) => !d.pending).map((d) => ({ date: d.date, paid })), left: 0, pending: list.filter((d) => d.pending).length });
        continue;
      }
      let carried = 0;
      let month = begins;
      let current: TypeMonth = { available: 0, carried: 0, days: [], left: 0, pending: 0 };
      // Month by month up to the one asked for; nothing before leave started or before joining.
      while (month <= key) {
        const available = carried + allowance;
        const list = taken.get(`${person.id}|${typeId}|${month}`) ?? [];
        let left = available;
        const days = list.filter((d) => !d.pending).map((d) => {
          const paid = Math.min(Math.max(left, 0), 1);
          left -= paid;
          return { date: d.date, paid };
        });
        current = { available, carried, days, left: Math.max(left, 0), pending: list.filter((d) => d.pending).length };
        carried = current.left;
        month = shiftMonth(month, 1);
      }
      byType.set(typeId, current);
    }
    result.set(person.id, byType);
  }
  return result;
}
