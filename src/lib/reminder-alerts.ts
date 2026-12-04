import "server-only";

import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";

/**
 * Turns reminders that have come due into notifications, once each. There is no scheduler, so anyone's
 * open app sends everyone's: a colleague gets the alert and email even while signed out.
 */
export async function fireDueReminders() {
  const due = await prisma.reminder.findMany({
    where: { doneAt: null, notifiedAt: null, dueAt: { lte: new Date() } },
    include: { createdBy: true },
    orderBy: { dueAt: "asc" },
    take: 20,
  });
  for (const r of due) {
    // Claimed first, so two open tabs can't send it twice.
    const claimed = await prisma.reminder.updateMany({ where: { id: r.id, notifiedAt: null }, data: { notifiedAt: new Date() } });
    if (claimed.count === 0) continue;
    const from = r.createdById === r.assigneeId ? "" : ` from ${r.createdBy.firstName}`;
    await notify([r.assigneeId], { type: "REMINDER", title: `Reminder${from}: ${r.title}`, body: r.note ?? undefined, link: "/reminders" });
  }
}
