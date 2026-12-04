import "server-only";

import { dateOnly } from "@/lib/date";
import { prisma } from "@/lib/prisma";

const DAY = 86_400_000;

/**
 * Leave that touches a range of days. Everyone may see who is away and when; the type of leave and
 * the reason stay between the person, their manager and HR.
 */
export function leaveBetween(from: Date, to: Date, options: { employeeIds?: string[]; withPending?: boolean } = {}) {
  return prisma.leaveRequest.findMany({
    where: {
      status: { in: options.withPending ? ["APPROVED", "PENDING"] : ["APPROVED"] },
      startDate: { lte: to },
      endDate: { gte: from },
      ...(options.employeeIds && { employeeId: { in: options.employeeIds } }),
      employee: { status: { not: "EXITED" } },
    },
    select: { id: true, employeeId: true, startDate: true, endDate: true, status: true, employee: { select: { firstName: true, lastName: true, designation: true } } },
    orderBy: [{ startDate: "asc" }],
  });
}

const dayMonth = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** "8 Dec", "8–10 Dec" or "28 Dec – 2 Jan". */
export function shortRange(start: Date, end: Date) {
  if (start.getTime() === end.getTime()) return dayMonth(start);
  return start.getUTCMonth() === end.getUTCMonth() && start.getUTCFullYear() === end.getUTCFullYear() ? `${start.getUTCDate()}–${dayMonth(end)}` : `${dayMonth(start)} – ${dayMonth(end)}`;
}

/** A short "on leave 8–10 Dec" note for each person with approved leave in the coming days. */
export async function awayNotes(days = 21) {
  const today = dateOnly();
  const notes = new Map<string, string>();
  for (const leave of await leaveBetween(today, new Date(today.getTime() + days * DAY))) {
    const text = `${leave.startDate <= today ? "away now, " : "on leave "}${shortRange(leave.startDate, leave.endDate)}`;
    notes.set(leave.employeeId, notes.has(leave.employeeId) ? `${notes.get(leave.employeeId)}, ${shortRange(leave.startDate, leave.endDate)}` : text);
  }
  return notes;
}

/** Every day, as a timestamp, that each of these people has approved leave within a range. */
export async function leaveDays(employeeIds: string[], from: Date, to: Date) {
  const days = new Map<string, Set<number>>(employeeIds.map((id) => [id, new Set()]));
  for (const leave of await leaveBetween(from, to, { employeeIds })) {
    for (let t = Math.max(leave.startDate.getTime(), from.getTime()); t <= Math.min(leave.endDate.getTime(), to.getTime()); t += DAY) {
      days.get(leave.employeeId)?.add(t);
    }
  }
  return days;
}
