"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireModule } from "@/lib/access";
import { taskScope } from "@/lib/client-scope";
import { formatDate } from "@/lib/date";
import { notify } from "@/lib/notify";
import { canManageClients } from "@/lib/permissions";
import { strategistsFor } from "@/lib/post-tasks";
import { canRequestDue } from "@/lib/task-due";
import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/session";

export type DueState = { error?: string; ok?: boolean } | undefined;

const Input = z.object({
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Pick a date." }),
  reason: z.string().trim().min(5, { message: "Give a reason, so the others understand." }).max(500),
});

async function load(session: SessionPayload, taskId: string) {
  return prisma.task.findFirst({
    where: { id: taskId, AND: [taskScope(session)] },
    include: { project: { include: { client: { select: { id: true, name: true } } } }, assignees: { select: { employeeId: true } }, socialPost: { select: { scheduledFor: true, title: true } } },
  });
}

function refresh(taskId: string) {
  revalidatePath(`/tasks/${taskId}`);
  revalidatePath("/tasks");
  revalidatePath("/dashboard");
  revalidatePath("/workload");
}

/** The assignee moves the date, and says why. Everyone looking after the client is told. */
export async function changeDueDate(taskId: string, _state: DueState, formData: FormData): Promise<DueState> {
  const session = await requireModule("tasks");
  const task = await load(session, taskId);
  if (!task) return { error: "Task not found." };
  if (!task.assignees.some((a) => a.employeeId === session.employeeId)) return { error: "Only the person doing the task changes its date. Others can request one." };
  if (task.status === "DONE") return { error: "This task is finished." };

  const input = Input.safeParse({ dueDate: formData.get("dueDate"), reason: formData.get("reason") });
  if (!input.success) return { error: input.error.issues[0]?.message ?? "Invalid input." };
  const toDue = new Date(input.data.dueDate);
  if (task.dueDate?.getTime() === toDue.getTime()) return { error: "That is already the due date." };

  await prisma.$transaction([
    prisma.task.update({ where: { id: taskId }, data: { dueDate: toDue } }),
    prisma.taskDueChange.create({ data: { taskId, byId: session.employeeId, kind: "CHANGED", fromDue: task.dueDate, toDue, reason: input.data.reason, status: "APPLIED" } }),
  ]);

  const late = task.socialPost && toDue > task.socialPost.scheduledFor ? " That is after the post date." : "";
  const people = [...(await strategistsFor(task.project.client.id)), task.createdById, task.project.ownerId];
  await notify(people, { type: "TASK_DUE_CHANGED", title: `${session.name} moved the due date of "${task.title}" to ${formatDate(toDue)}`, body: `${input.data.reason}.${late}`, link: `/tasks/${taskId}` }, session.employeeId);
  refresh(taskId);
  return { ok: true };
}

/** A strategist (or manager) asks the assignee for a different date. It only applies if the assignee accepts. */
export async function requestDueDate(taskId: string, _state: DueState, formData: FormData): Promise<DueState> {
  const session = await requireModule("tasks");
  const task = await load(session, taskId);
  if (!task) return { error: "Task not found." };
  if (!(await canRequestDue(session, task))) return { error: "You can't request a date for this task." };
  if (task.status === "DONE") return { error: "This task is finished." };

  const input = Input.safeParse({ dueDate: formData.get("dueDate"), reason: formData.get("reason") });
  if (!input.success) return { error: input.error.issues[0]?.message ?? "Invalid input." };
  const toDue = new Date(input.data.dueDate);
  if (task.dueDate?.getTime() === toDue.getTime()) return { error: "That is already the due date." };
  if (await prisma.taskDueChange.count({ where: { taskId, status: "PENDING" } })) return { error: "A request is already waiting for an answer." };

  await prisma.taskDueChange.create({ data: { taskId, byId: session.employeeId, kind: "REQUESTED", fromDue: task.dueDate, toDue, reason: input.data.reason, status: "PENDING" } });
  await notify(task.assignees.map((a) => a.employeeId), { type: "TASK_DUE_REQUEST", title: `${session.name} asks for "${task.title}" by ${formatDate(toDue)}`, body: input.data.reason, link: `/tasks/${taskId}` }, session.employeeId);
  refresh(taskId);
  return { ok: true };
}

/** The assignee answers a request. Accepting moves the date. */
export async function decideDueRequest(changeId: string, accept: boolean, _state: DueState, formData: FormData): Promise<DueState> {
  const session = await requireModule("tasks");
  const change = await prisma.taskDueChange.findFirst({ where: { id: changeId, status: "PENDING" } });
  if (!change) return { error: "That request has already been answered." };
  const task = await load(session, change.taskId);
  if (!task) return { error: "Task not found." };
  if (!task.assignees.some((a) => a.employeeId === session.employeeId) && !canManageClients(session.role)) return { error: "Only the person doing the task answers this." };

  const note = String(formData.get("note") ?? "").trim().slice(0, 300);
  if (!accept && !note) return { error: "Say why you are declining." };

  await prisma.$transaction([
    prisma.taskDueChange.update({ where: { id: changeId }, data: { status: accept ? "ACCEPTED" : "DECLINED", decidedById: session.employeeId, decidedAt: new Date(), decisionNote: note || null } }),
    ...(accept ? [prisma.task.update({ where: { id: task.id }, data: { dueDate: change.toDue } })] : []),
  ]);
  await notify([change.byId], { type: "TASK_DUE_ANSWER", title: `${session.name} ${accept ? "accepted" : "declined"} your date for "${task.title}"`, body: accept ? `Now due ${formatDate(change.toDue)}` : note, link: `/tasks/${task.id}` }, session.employeeId);
  refresh(task.id);
  return { ok: true };
}
