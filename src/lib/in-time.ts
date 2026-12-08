import "server-only";

import { dateOnly } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { istMoment, shiftFor } from "@/lib/work-hours";

const EARLIEST_AUTO = "06:00"; // India time

/**
 * Records today's in-time if there isn't one yet; an existing one is never moved. It is the
 * first sign-in of the day, or, for people who stay signed in, the first time they use the app
 * that day. Saving or changing the day's to-dos does not touch it.
 *
 * `auto` is for in-times taken from sign-in or app use: those are only recorded on working days
 * (not Sundays, holidays or days of approved leave), so looking at the app on a day off doesn't
 * mark someone present, and only from 6 am, so working past midnight doesn't start the next day.
 * Pressing Check in records it on any day, at any time.
 */
export async function recordInTime(employeeId: string, { at = new Date(), auto = false } = {}) {
  const date = dateOnly(at);
  const key = { employeeId_date: { employeeId, date } };
  const existing = await prisma.attendanceRecord.findUnique({ where: key, select: { checkIn: true } });
  if (existing?.checkIn) return existing.checkIn;
  if (auto && (at < istMoment(date, EARLIEST_AUTO) || !(await isWorkingDay(employeeId, date)))) return null;
  const saved = await prisma.attendanceRecord.upsert({
    where: key,
    update: { checkIn: at, lastActiveAt: at, status: "PRESENT" },
    create: { employeeId, date, checkIn: at, lastActiveAt: at, status: "PRESENT" },
  });
  return saved.checkIn;
}

async function isWorkingDay(employeeId: string, date: Date) {
  if (!shiftFor(date, await getSettings())) return false;
  const [holiday, leave] = await Promise.all([
    prisma.holiday.findFirst({ where: { date, isOptional: false }, select: { id: true } }),
    prisma.leaveRequest.findFirst({ where: { employeeId, status: "APPROVED", startDate: { lte: date }, endDate: { gte: date } }, select: { id: true } }),
  ]);
  return !holiday && !leave;
}
