import "server-only";

import { clientScope, projectScope } from "@/lib/client-scope";
import { dateOnly, formatDate } from "@/lib/date";
import { canManageClients } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import type { SessionPayload } from "@/lib/session";
import { dueBucket } from "@/lib/tasks";
import { carryForward } from "@/lib/todo-carry";

/** Projects this person may add a task to. */
export function taskProjectsWhere(session: SessionPayload) {
  return {
    status: { in: ["PLANNING", "ACTIVE"] },
    AND: [canManageClients(session.role) ? projectScope(session) : { OR: [{ ownerId: session.employeeId }, { members: { some: { employeeId: session.employeeId } } }] }],
  };
}

export async function loadTodayPlan(session: SessionPayload) {
  const today = dateOnly();
  await carryForward(session.employeeId);
  const [list, tasks, projects, clients] = await Promise.all([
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
    prisma.client.findMany({ where: { status: "ACTIVE", AND: [clientScope(session)] }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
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
        // Before the plan is confirmed, whatever is due and whatever was carried over is ticked.
        selected: planned.has(t.id) || (!list?.submittedAt && (bucket === "overdue" || bucket === "today")),
      };
    })
    .sort((a, b) => a.rank - b.rank);

  // Tasks planned earlier today stay in the plan even after they're finished.
  const hidden = [...planned].filter((id) => !choices.some((c) => c.id === id)) as string[];

  const carried = list?.items.filter((i) => i.carriedFrom) ?? [];
  const oldest = carried.reduce<Date | null>((min, i) => (!min || i.carriedFrom! < min ? i.carriedFrom : min), null);

  return {
    carried: carried.length ? { count: carried.length, since: formatDate(oldest!) } : null,
    minimum: Math.max((await getSettings()).minDailyTodos, 1),
    submitted: Boolean(list?.submittedAt),
    tasks: choices,
    keptTaskIds: hidden,
    notes: list?.items.filter((i) => !i.taskId).map((i) => ({ text: i.description, clientId: i.clientId })) ?? [],
    clients: clients.map((c) => ({ id: c.id, label: c.name })),
    projects: projects.map((p) => ({ id: p.id, label: `${p.client.name} / ${p.name}` })),
  };
}

export type TodayPlanData = Awaited<ReturnType<typeof loadTodayPlan>>;
