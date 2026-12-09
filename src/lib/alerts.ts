import "server-only";

import { dateOnly } from "@/lib/date";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { istMoment, minutesOf, shiftFor } from "@/lib/work-hours";

const startOfDay = () => istMoment(dateOnly(), "00:00");

/** Tells people their meeting starts soon, once each. Any open app sends everyone's, as with reminders. */
export async function sendEventAlerts() {
  const now = new Date();
  const soon = await prisma.calendarEvent.findMany({
    where: { alertedAt: null, startsAt: { gt: new Date(now.getTime() - 5 * 60_000), lte: new Date(now.getTime() + 15 * 60_000) } },
    include: { attendees: { select: { employeeId: true } } },
    take: 20,
  });
  for (const event of soon) {
    const claimed = await prisma.calendarEvent.updateMany({ where: { id: event.id, alertedAt: null }, data: { alertedAt: now } });
    if (!claimed.count) continue;
    const minutes = Math.max(Math.round((event.startsAt.getTime() - now.getTime()) / 60_000), 0);
    const when = minutes <= 1 ? "now" : `in ${minutes} minutes`;
    await notify([event.ownerId, ...event.attendees.map((a) => a.employeeId)], { type: "EVENT_SOON", title: `Starting ${when}: ${event.title}`, body: event.location ?? undefined, link: `/calendar/${event.id}` }, undefined, { email: false });
  }
}

async function alreadySent(userId: string, type: string) {
  return Boolean(await prisma.notification.findFirst({ where: { userId, type, createdAt: { gte: startOfDay() } }, select: { id: true } }));
}

/**
 * Two nudges for the person using the app, each once a day on a working day: tasks due today or
 * late, and an hour before the day ends, to-dos still unticked.
 */
export async function sendDailyNudges(session: { employeeId: string; userId: string }) {
  const today = dateOnly();
  const settings = await getSettings();
  const shift = shiftFor(today, settings);
  if (!shift) return;
  const nowMinutes = Math.floor((Date.now() - istMoment(today, "00:00").getTime()) / 60_000);

  if (nowMinutes >= minutesOf(shift.start) && !(await alreadySent(session.userId, "TASK_DUE"))) {
    const due = await prisma.task.findMany({
      where: { status: { not: "DONE" }, dueDate: { lte: today }, assignees: { some: { employeeId: session.employeeId } } },
      select: { dueDate: true },
    });
    if (due.length) {
      const late = due.filter((t) => t.dueDate && t.dueDate < today).length;
      await notify([session.employeeId], { type: "TASK_DUE", title: `${due.length} ${due.length === 1 ? "task" : "tasks"} due today or late`, body: late ? `${late} already overdue` : undefined, link: "/tasks" }, undefined, { email: false });
    }
  }

  if (nowMinutes >= minutesOf(shift.end) - 60 && nowMinutes < minutesOf(shift.end) + 120 && !(await alreadySent(session.userId, "TODO_OPEN"))) {
    const open = await prisma.dailyTodoItem.count({ where: { completed: false, todoList: { employeeId: session.employeeId, date: today } } });
    if (open) await notify([session.employeeId], { type: "TODO_OPEN", title: `${open} ${open === 1 ? "to-do" : "to-dos"} still open today`, body: "Tick off what's done; the rest moves to tomorrow.", link: "/today-plan" }, undefined, { email: false });
  }
}
