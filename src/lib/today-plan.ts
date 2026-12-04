import "server-only";

import { projectScope } from "@/lib/client-scope";
import { dateOnly, formatDate } from "@/lib/date";
import { canManageClients } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import type { SessionPayload } from "@/lib/session";
import { dueBucket } from "@/lib/tasks";

/** Projects this person may add a task to. */
export function taskProjectsWhere(session: SessionPayload) {
  return {
    status: { in: ["PLANNING", "ACTIVE"] },
    AND: [canManageClients(session.role) ? projectScope(session) : { OR: [{ ownerId: session.employeeId }, { members: { some: { employeeId: session.employeeId } } }] }],
  };
}

export async function loadTodayPlan(session: SessionPayload) {
  const today = dateOnly();
  const [list, tasks, projects] = await Promise.all([
    prisma.dailyTodoList.findUnique({
      where: { employeeId_date: { employeeId: session.employeeId, date: today } },
      include: { items: { orderBy: { order: "asc" } } },
    }),
    prisma.task.findMany({
      where: { assignees: { some: { employeeId: session.employeeId } }, status: { not: "DONE" } },
      include: { project: { include: { client: { select: { name: true } } } } },
      orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
      take: 50,
    }),
    prisma.project.findMany({ where: taskProjectsWhere(session), include: { client: { select: { name: true } } }, orderBy: { name: "asc" } }),
  ]);

  const planned = new Set(list?.items.map((i) => i.taskId).filter(Boolean));
  const order = { overdue: 0, today: 1, upcoming: 2, none: 3 } as const;
  const choices = tasks
    .map((t) => {
      const bucket = dueBucket(t.dueDate, t.status, today);
      return {
        id: t.id,
        title: t.title,
        context: `${t.project.client.name} / ${t.project.name}`,
        due: bucket === "overdue" ? "Overdue" : bucket === "today" ? "Due today" : t.dueDate ? formatDate(t.dueDate) : "",
        urgent: bucket === "overdue" || bucket === "today",
        rank: order[bucket],
        // On the first visit of the day, whatever is due is already ticked.
        selected: list?.submittedAt ? planned.has(t.id) : bucket === "overdue" || bucket === "today",
      };
    })
    .sort((a, b) => a.rank - b.rank);

  // Tasks planned earlier today stay in the plan even after they're finished.
  const hidden = [...planned].filter((id) => !choices.some((c) => c.id === id)) as string[];

  return {
    minimum: Math.max((await getSettings()).minDailyTodos, 1),
    submitted: Boolean(list?.submittedAt),
    tasks: choices,
    keptTaskIds: hidden,
    notes: list?.items.filter((i) => !i.taskId).map((i) => i.description) ?? [],
    projects: projects.map((p) => ({ id: p.id, label: `${p.client.name} / ${p.name}` })),
  };
}

export type TodayPlanData = Awaited<ReturnType<typeof loadTodayPlan>>;
