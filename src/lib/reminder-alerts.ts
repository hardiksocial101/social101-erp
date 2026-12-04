import "server-only";

import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";

/** Turns this person's reminders that have come due into notifications, once each. */
export async function fireDueReminders(employeeId: string) {
  const due = await prisma.reminder.findMany({
    where: { assigneeId: employeeId, doneAt: null, notifiedAt: null, dueAt: { lte: new Date() } },
    include: { createdBy: true },
    take: 10,
  });
  for (const r of due) {
    // Claimed first, so two open tabs can't send it twice.
    const claimed = await prisma.reminder.updateMany({ where: { id: r.id, notifiedAt: null }, data: { notifiedAt: new Date() } });
    if (claimed.count === 0) continue;
    const from = r.createdById === employeeId ? "" : ` from ${r.createdBy.firstName}`;
    await notify([employeeId], { type: "REMINDER", title: `Reminder${from}: ${r.title}`, body: r.note ?? undefined, link: "/reminders" });
  }
}
