import "server-only";

import { dateOnly } from "@/lib/date";
import { prisma } from "@/lib/prisma";

/**
 * Records today's in-time if there isn't one yet; an existing one is never moved. Called at
 * sign-in and when the day's plan is first saved, because people now stay signed in for weeks
 * and may never sign in on a given morning. Returns the in-time that stands.
 */
export async function recordInTime(employeeId: string, at = new Date()) {
  const key = { employeeId_date: { employeeId, date: dateOnly(at) } };
  const existing = await prisma.attendanceRecord.findUnique({ where: key });
  if (existing?.checkIn) return existing.checkIn;
  const saved = await prisma.attendanceRecord.upsert({
    where: key,
    update: { checkIn: at, lastActiveAt: at, status: "PRESENT" },
    create: { employeeId, date: dateOnly(at), checkIn: at, lastActiveAt: at, status: "PRESENT" },
  });
  return saved.checkIn!;
}
