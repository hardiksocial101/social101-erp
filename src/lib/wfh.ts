import "server-only";

import { dateOnly } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { isWorkday } from "@/lib/week";

/** The note a day carries when its check-in came from a scheduled shoot. */
export const SHOOT_NOTE = "On a shoot: ";

/** The working days (Monday to Saturday, not a company holiday) from one date to another, inclusive. */
export async function wfhDays(start: Date, end: Date) {
  const first = dateOnly(start);
  const last = dateOnly(end);
  const holidays = new Set((await prisma.holiday.findMany({ where: { date: { gte: first, lte: last }, isOptional: false }, select: { date: true } })).map((h) => h.date.getTime()));
  const days: Date[] = [];
  for (const cursor = new Date(first); cursor <= last; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    if (isWorkday(cursor) && !holidays.has(cursor.getTime())) days.push(new Date(cursor));
  }
  return days;
}

export async function workingFromHome(employeeId: string, date: Date) {
  const request = await prisma.wfhRequest.findFirst({ where: { employeeId, status: "APPROVED", startDate: { lte: date }, endDate: { gte: date } }, select: { id: true } });
  return Boolean(request);
}

export type Duty = { kind: "WFH" | "SHOOT"; label: string };

/**
 * Whether this person is expected to be somewhere other than the office on this day, in a way the
 * company already knows about: an approved work-from-home day, or crew on a shoot that is scheduled.
 * Location check-in isn't asked of them that day, because there is nothing to explain.
 */
export async function dutyElsewhere(employeeId: string, date: Date): Promise<Duty | null> {
  if (await workingFromHome(employeeId, date)) return { kind: "WFH", label: "Working from home" };
  const crew = await prisma.shootCrew.findFirst({
    where: { employeeId, shoot: { date, status: { in: ["SCHEDULED", "COMPLETED"] } } },
    select: { shoot: { select: { title: true, client: { select: { name: true } } } } },
  });
  return crew ? { kind: "SHOOT", label: `${SHOOT_NOTE}${crew.shoot.title} (${crew.shoot.client.name})` } : null;
}
