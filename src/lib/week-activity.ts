import "server-only";

import { leaveDays } from "@/lib/availability";
import { dateOnly } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { getWeekRange } from "@/lib/week";

const DAY = 86_400_000;

export type WeekDay = {
  date: Date;
  future: boolean;
  today: boolean;
  away: "leave" | "holiday" | null;
  planned: boolean; // the morning plan was confirmed
  items: { id: string; description: string; completed: boolean; carriedFrom: Date | null }[];
  report: { summary: string; blockers: string | null } | null;
};

export type WeekActivity = {
  start: Date;
  end: Date;
  days: WeekDay[];
  totals: { tasks: number; done: number; pending: number; carriedIn: number; reports: number; workdays: number };
  pending: { description: string; since: Date }[]; // still open at the end of the week
};

/**
 * One person's week, Monday to Saturday: each day's to-do list and daily report, with totals.
 * Unfinished items are copied to the next day's list, so a task can appear on several days;
 * the totals count each task once, by the day it was first planned and its wording.
 */
export async function weekActivity(employeeId: string, weekStart: Date): Promise<WeekActivity> {
  const { start, end } = getWeekRange(weekStart);
  const today = dateOnly();
  const [lists, reports, holidays, leaveByPerson] = await Promise.all([
    prisma.dailyTodoList.findMany({
      where: { employeeId, date: { gte: start, lte: end } },
      include: { items: { orderBy: { order: "asc" }, select: { id: true, description: true, completed: true, carriedFrom: true } } },
    }),
    prisma.dailyWorkReport.findMany({ where: { employeeId, date: { gte: start, lte: end } }, select: { date: true, summary: true, blockers: true } }),
    prisma.holiday.findMany({ where: { date: { gte: start, lte: end }, isOptional: false }, select: { date: true } }),
    leaveDays([employeeId], start, end),
  ]);
  const listByDay = new Map(lists.map((l) => [l.date.getTime(), l]));
  const reportByDay = new Map(reports.map((r) => [r.date.getTime(), r]));
  const holidayDays = new Set(holidays.map((h) => h.date.getTime()));
  const leave = leaveByPerson.get(employeeId) ?? new Set<number>();

  const days: WeekDay[] = [];
  const tasks = new Map<string, { description: string; since: Date; done: boolean }>();
  let workdays = 0;
  for (let t = start.getTime(); t <= end.getTime(); t += DAY) {
    const list = listByDay.get(t);
    const report = reportByDay.get(t);
    const away = leave.has(t) ? "leave" : holidayDays.has(t) ? "holiday" : null;
    const future = t > today.getTime();
    if (!away && !future && (t !== today.getTime() || report)) workdays++; // today counts once its report is in
    days.push({
      date: new Date(t),
      future,
      today: t === today.getTime(),
      away,
      planned: Boolean(list?.submittedAt),
      items: list?.items ?? [],
      report: report ? { summary: report.summary, blockers: report.blockers } : null,
    });
    for (const item of list?.items ?? []) {
      const since = item.carriedFrom ?? new Date(t);
      const key = `${since.getTime()}|${item.description.trim().toLowerCase()}`;
      const seen = tasks.get(key);
      tasks.set(key, { description: item.description, since, done: (seen?.done ?? false) || item.completed });
    }
  }

  // A task is still pending if it was not ticked off on any day of the week.
  const all = [...tasks.values()];
  const pending = all.filter((x) => !x.done).map((x) => ({ description: x.description, since: x.since }));
  return {
    start,
    end,
    days,
    totals: {
      tasks: all.length,
      done: all.filter((x) => x.done).length,
      pending: pending.length,
      carriedIn: all.filter((x) => x.since.getTime() < start.getTime()).length,
      reports: reports.length,
      workdays,
    },
    pending,
  };
}
