import "server-only";

import { dateOnly } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { istMoment, shiftFor } from "@/lib/work-hours";

export const AUTO_NOTE = "Checked out automatically";

let lastRun = 0;

/**
 * Anyone who checked in on an earlier day and never checked out is checked out when they last used
 * the app that day, and no later than the end of that day's working hours (6:45 pm on weekdays and
 * 4:30 pm on Saturdays by default), so leaving early counts only the hours actually there. It waits
 * until the day is over, so people working late can still check out themselves. Their unticked
 * to-dos stay pending and move to their next day. Runs as people use the app, at most every five minutes.
 */
export async function autoCheckOutMissed() {
  if (Date.now() - lastRun < 5 * 60_000) return;
  lastRun = Date.now();
  const settings = await getSettings();
  if (!settings.autoCheckOut) return;

  const open = await prisma.attendanceRecord.findMany({
    where: { checkIn: { not: null }, checkOut: null, date: { lt: dateOnly() } },
    select: { id: true, date: true, checkIn: true, lastActiveAt: true, notes: true },
    take: 500,
  });
  for (const record of open) {
    // Work on a Sunday ends at the weekday time.
    const end = istMoment(record.date, shiftFor(record.date, settings)?.end ?? settings.weekdayEnd);
    // Days recorded before activity was tracked have no last activity; they end at the day's end.
    const seen = record.lastActiveAt ?? end;
    const out = seen < end ? seen : end;
    await prisma.attendanceRecord.updateMany({
      where: { id: record.id, checkOut: null },
      data: {
        // Someone who checked in after the day's end is checked out when they came in.
        checkOut: out < record.checkIn! ? record.checkIn : out,
        notes: [record.notes, AUTO_NOTE].filter(Boolean).join(" · ").slice(0, 500),
      },
    });
  }
}
