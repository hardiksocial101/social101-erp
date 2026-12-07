import "server-only";

import { dateOnly } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

export const AUTO_NOTE = "Checked out automatically";

let lastRun = 0;

/** The moment `time` (HH:MM, India time) falls on the date-only `day`. */
export function istMoment(day: Date, time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  return new Date(day.getTime() + (hours * 60 + minutes - 330) * 60_000);
}

/**
 * Anyone who checked in on an earlier day and never checked out gets the company's automatic
 * check-out time for that day. It waits until the day is over, so people working late can still
 * check out themselves. Their unticked to-dos stay pending and move to their next day.
 * Runs as people use the app, at most every five minutes.
 */
export async function autoCheckOutMissed() {
  if (Date.now() - lastRun < 5 * 60_000) return;
  lastRun = Date.now();
  const time = (await getSettings()).autoCheckOut;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return;

  const open = await prisma.attendanceRecord.findMany({
    where: { checkIn: { not: null }, checkOut: null, date: { lt: dateOnly() } },
    select: { id: true, date: true, checkIn: true, notes: true },
    take: 500,
  });
  for (const record of open) {
    const out = istMoment(record.date, time);
    await prisma.attendanceRecord.updateMany({
      where: { id: record.id, checkOut: null },
      data: {
        // Someone who checked in after that time is checked out when they came in.
        checkOut: out < record.checkIn! ? record.checkIn : out,
        notes: [record.notes, AUTO_NOTE].filter(Boolean).join(" · ").slice(0, 500),
      },
    });
  }
}
