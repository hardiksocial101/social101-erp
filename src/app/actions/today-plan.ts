"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clientScope } from "@/lib/client-scope";
import { verifySession } from "@/lib/dal";
import { dateOnly } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { taskProjectsWhere } from "@/lib/today-plan";

export type TodoPlanState = { error?: string } | undefined;

export async function submitTodoList(_state: TodoPlanState, formData: FormData): Promise<TodoPlanState> {
  const session = await verifySession();
  const today = dateOnly();
  const me = session.employeeId;

  const existing = await prisma.dailyTodoList.findUnique({
    where: { employeeId_date: { employeeId: me, date: today } },
    include: { items: true },
  });
  const alreadyPlanned = new Set(existing?.items.map((i) => i.taskId).filter(Boolean));

  // Only tasks assigned to this person (or already in today's plan) can be put on it.
  const picked = await prisma.task.findMany({
    where: {
      id: { in: formData.getAll("taskId").map(String) },
      OR: [{ assignees: { some: { employeeId: me } } }, { id: { in: [...alreadyPlanned] as string[] } }],
    },
    include: { project: { select: { clientId: true } } },
  });

  const texts = formData.getAll("item").map((v) => String(v).trim().slice(0, 500));
  const targets = formData.getAll("itemProject").map(String);
  // A row is "", "client:ID" (a to-do for that client) or a project id (becomes a task there).
  const notes = texts
    .map((text, i) => {
      const target = targets[i] ?? "";
      return target.startsWith("client:") ? { text, projectId: "", clientId: target.slice(7) } : { text, projectId: target, clientId: "" };
    })
    .filter((n) => n.text);

  const minimum = (await getSettings()).minDailyTodos;
  if (picked.length + notes.length < Math.max(minimum, 1)) {
    return { error: `Plan at least ${Math.max(minimum, 1)} things for today. You have ${picked.length + notes.length}.` };
  }

  const allowed = new Set(
    (await prisma.project.findMany({ where: taskProjectsWhere(session), select: { id: true } })).map((p) => p.id)
  );
  if (notes.some((n) => n.projectId && !allowed.has(n.projectId))) return { error: "You can't add tasks to that project." };
  const clientIds = [...new Set(notes.map((n) => n.clientId).filter(Boolean))];
  const clients = clientIds.length ? await prisma.client.findMany({ where: { id: { in: clientIds }, AND: [clientScope(session)] }, select: { id: true } }) : [];
  if (clients.length !== clientIds.length) return { error: "You can't add to-dos for that client." };

  const wasDone = new Set(existing?.items.filter((i) => i.completed).map((i) => i.taskId ?? i.description));
  // Items carried over from an earlier day keep that day.
  const carriedFrom = new Map(existing?.items.filter((i) => i.carriedFrom).map((i) => [i.taskId ?? i.description, i.carriedFrom]));

  await prisma.$transaction(async (tx) => {
    const rows = picked.map((t) => ({ description: t.title, taskId: t.id as string | null, clientId: t.project.clientId as string | null, completed: t.status === "DONE", carriedFrom: carriedFrom.get(t.id) ?? null }));
    for (const note of notes) {
      // "Add to project" turns the to-do into a real task, assigned to its author and due today.
      const task = note.projectId
        ? await tx.task.create({
            data: { projectId: note.projectId, title: note.text, dueDate: today, createdById: me, assignees: { create: { employeeId: me } } },
            include: { project: { select: { clientId: true } } },
          })
        : null;
      rows.push({ description: note.text, taskId: task?.id ?? null, clientId: task?.project.clientId ?? (note.clientId || null), completed: wasDone.has(note.text), carriedFrom: carriedFrom.get(note.text) ?? null });
    }

    const list = await tx.dailyTodoList.upsert({
      where: { employeeId_date: { employeeId: me, date: today } },
      update: { submittedAt: new Date() },
      create: { employeeId: me, date: today, submittedAt: new Date() },
    });
    await tx.dailyTodoItem.deleteMany({ where: { todoListId: list.id } });
    await tx.dailyTodoItem.createMany({ data: rows.map((row, order) => ({ ...row, todoListId: list.id, order })) });
  });

  // The whole app unlocks, so every cached page is refreshed.
  revalidatePath("/", "layout");
  // The pop-up closes over the page you were on; the plan page moves you to the dashboard.
  if (formData.get("stay") !== "1") redirect("/dashboard");
}
