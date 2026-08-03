import "server-only";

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

  const todoByDate = new Map(todoLists.map((t) => [t.date.getTime(), t]));
  const reportDates = new Set(reports.map((r) => r.date.getTime()));

  const days: DailyProductivity[] = [];
  const cursor = dateOnly(from);
  const end = dateOnly(to);

  while (cursor <= end) {
    if (isWorkday(cursor)) {
      const todo = todoByDate.get(cursor.getTime());
      const todoSubmitted = Boolean(todo?.submittedAt);
      const completed = todo?.items.filter((i) => i.completed).length ?? 0;
      const total = todo?.items.length ?? 0;
      const todoCompletionRate = todoSubmitted && total > 0 ? Math.round((completed / total) * 100) : 0;
      const reportSubmitted = reportDates.has(cursor.getTime());

      let score = todoSubmitted ? todoCompletionRate : 0;
      if (!reportSubmitted) score = Math.round(score * 0.5);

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
