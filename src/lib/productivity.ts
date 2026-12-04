import "server-only";

import { leaveDays } from "@/lib/availability";
import { prisma } from "@/lib/prisma";
import { dateOnly } from "@/lib/date";
import { isWorkday } from "@/lib/week";

export type DailyProductivity = {
  date: Date;
  todoSubmitted: boolean;
  todoCompletionRate: number; // 0-100
  reportSubmitted: boolean;
  score: number; // 0-100
};

/** One day's score: the share of the to-do list finished, halved when no report was sent. */
export function scoreDay(todo: { submittedAt: Date | null; items: { completed: boolean }[] } | undefined, reportSubmitted: boolean) {
  const total = todo?.items.length ?? 0;
  const done = todo?.items.filter((i) => i.completed).length ?? 0;
  const todoCompletionRate = todo?.submittedAt && total > 0 ? Math.round((done / total) * 100) : 0;
  return { todoCompletionRate, score: reportSubmitted ? todoCompletionRate : Math.round(todoCompletionRate * 0.5) };
}

/** Computes a per-workday productivity score from todo completion + report submission. Read-only/derived, not stored. */
export async function getDailyProductivity(employeeId: string, from: Date, to: Date): Promise<DailyProductivity[]> {
  const [todoLists, reports] = await Promise.all([
    prisma.dailyTodoList.findMany({
      where: { employeeId, date: { gte: from, lte: to } },
      include: { items: true },
    }),
    prisma.dailyWorkReport.findMany({
      where: { employeeId, date: { gte: from, lte: to } },
    }),
  ]);

  const away = (await leaveDays([employeeId], dateOnly(from), dateOnly(to))).get(employeeId)!;

  const todoByDate = new Map(todoLists.map((t) => [t.date.getTime(), t]));
  const reportDates = new Set(reports.map((r) => r.date.getTime()));

  const days: DailyProductivity[] = [];
  const cursor = dateOnly(from);
  const end = dateOnly(to);

  while (cursor <= end) {
    if (isWorkday(cursor) && !away.has(cursor.getTime())) {
      const todo = todoByDate.get(cursor.getTime());
      const todoSubmitted = Boolean(todo?.submittedAt);
      const reportSubmitted = reportDates.has(cursor.getTime());
      const { todoCompletionRate, score } = scoreDay(todo, reportSubmitted);

      days.push({ date: new Date(cursor), todoSubmitted, todoCompletionRate, reportSubmitted, score });
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return days;
}

export function averageScore(days: DailyProductivity[]) {
  if (days.length === 0) return 0;
  return Math.round(days.reduce((sum, d) => sum + d.score, 0) / days.length);
}
