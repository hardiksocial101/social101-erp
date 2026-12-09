"use server";

import { revalidatePath } from "next/cache";
import { projectScope, taskScope } from "@/lib/client-scope";
import { requireModule } from "@/lib/access";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/session";
import { normalizeTags } from "@/lib/work-tags";
import { canCreateTask, canEditTaskDetails, canUpdateTaskProgress } from "@/lib/permissions";
import { TaskCommentSchema, TaskFormSchema, TaskStatus } from "@/lib/validations/task";

export type TaskActionState = { error?: string } | undefined;

async function loadTask(session: SessionPayload, taskId: string) {
  const task = await prisma.task.findFirst({
    where: { id: taskId, AND: [taskScope(session)] },
    include: { project: true, assignees: true },
  });
  if (!task) return null;
  return { ...task, assigneeIds: task.assignees.map((a) => a.employeeId) };
}

async function notifyAssignees(employeeIds: string[], title: string, taskId: string, byEmployeeId: string) {
  await notify(employeeIds, { type: "TASK_ASSIGNED", title: "You were assigned a task", body: title, link: `/tasks/${taskId}` }, byEmployeeId);
}

function parseTaskForm(formData: FormData) {
  return TaskFormSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") ?? "",
    priority: formData.get("priority"),
    dueDate: formData.get("dueDate") ?? "",
    nature: formData.get("nature") ?? "",
    jobRole: formData.get("jobRole") ?? "",
    tags: formData.get("tags") ?? "",
    estimateHours: formData.get("estimateHours") ?? "",
  });
}

export async function createTask(
  projectId: string,
  _state: TaskActionState,
  formData: FormData
): Promise<TaskActionState> {
  const session = await requireModule("tasks");

  const project = await prisma.project.findFirst({ where: { id: projectId, AND: [projectScope(session)] }, include: { members: true } });
  if (!project) return { error: "Project not found." };
  const memberIds = project.members.map((m) => m.employeeId);
  if (!canCreateTask(session, { ownerId: project.ownerId, memberIds })) {
    return { error: "You aren't a member of this project." };
  }

  const validated = parseTaskForm(formData);
  if (!validated.success) return { error: validated.error.issues[0]?.message ?? "Invalid input." };

  const assigneeIds = formData
    .getAll("assigneeIds")
    .map(String)
    .filter((id) => memberIds.includes(id));

  const task = await prisma.task.create({
    data: {
      projectId,
      title: validated.data.title,
      description: validated.data.description || null,
      priority: validated.data.priority,
      dueDate: validated.data.dueDate ? new Date(validated.data.dueDate) : null,
      estimateHours: validated.data.estimateHours ? Number(validated.data.estimateHours) : null,
        nature: validated.data.nature || null,
        jobRole: validated.data.jobRole || null,
        tags: normalizeTags(validated.data.tags ?? ""),
      createdById: session.employeeId,
      assignees: { create: assigneeIds.map((employeeId) => ({ employeeId })) },
    },
  });

  await notifyAssignees(assigneeIds, task.title, task.id, session.employeeId);

  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/tasks");
  revalidatePath("/dashboard");
}

export async function updateTaskStatus(taskId: string, status: string) {
  const session = await requireModule("tasks");
  if (!(TaskStatus as readonly string[]).includes(status)) return { error: "Invalid status." };

  const task = await loadTask(session, taskId);
  if (!task) return { error: "Task not found." };
  if (!canUpdateTaskProgress(session, task)) return { error: "You can't update this task." };

  await prisma.task.update({
    where: { id: taskId },
    data: { status, completedAt: status === "DONE" ? new Date() : null },
  });

  revalidatePath(`/projects/${task.projectId}`);
  revalidatePath(`/tasks/${taskId}`);
  revalidatePath("/tasks");
  revalidatePath("/dashboard");
}

export async function updateTaskDetails(
  taskId: string,
  _state: TaskActionState,
  formData: FormData
): Promise<TaskActionState> {
  const session = await requireModule("tasks");

  const task = await loadTask(session, taskId);
  if (!task) return { error: "Task not found." };
  if (!canEditTaskDetails(session, task)) return { error: "You can't edit this task's details." };

  const validated = parseTaskForm(formData);
  if (!validated.success) return { error: validated.error.issues[0]?.message ?? "Invalid input." };

  const members = await prisma.projectMember.findMany({ where: { projectId: task.projectId } });
  const memberIds = members.map((m) => m.employeeId);
  const assigneeIds = formData
    .getAll("assigneeIds")
    .map(String)
    .filter((id) => memberIds.includes(id));
  const newlyAdded = assigneeIds.filter((id) => !task.assigneeIds.includes(id));

  const newDue = validated.data.dueDate ? new Date(validated.data.dueDate) : null;
  await prisma.$transaction(async (tx) => {
    if (newDue && task.dueDate?.getTime() !== newDue.getTime()) {
      await tx.taskDueChange.create({ data: { taskId, byId: session.employeeId, kind: "CHANGED", fromDue: task.dueDate, toDue: newDue, reason: "Edited in the task details", status: "APPLIED" } });
    }
    await tx.task.update({
      where: { id: taskId },
      data: {
        estimateHours: validated.data.estimateHours ? Number(validated.data.estimateHours) : null,
        title: validated.data.title,
        description: validated.data.description || null,
        priority: validated.data.priority,
        dueDate: validated.data.dueDate ? new Date(validated.data.dueDate) : null,
        nature: validated.data.nature || null,
        jobRole: validated.data.jobRole || null,
        tags: normalizeTags(validated.data.tags ?? ""),
      },
    });
    await tx.taskAssignee.deleteMany({ where: { taskId } });
    await tx.taskAssignee.createMany({ data: assigneeIds.map((employeeId) => ({ taskId, employeeId })) });
  });

  await notifyAssignees(newlyAdded, validated.data.title, taskId, session.employeeId);

  revalidatePath(`/projects/${task.projectId}`);
  revalidatePath(`/tasks/${taskId}`);
  revalidatePath("/tasks");
  revalidatePath("/dashboard");
}

export async function addTaskComment(
  taskId: string,
  _state: TaskActionState,
  formData: FormData
): Promise<TaskActionState> {
  const session = await requireModule("tasks");

  const task = await loadTask(session, taskId);
  if (!task) return { error: "Task not found." };
  if (!canUpdateTaskProgress(session, task)) return { error: "You can't comment on this task." };

  const validated = TaskCommentSchema.safeParse({ body: formData.get("body") });
  if (!validated.success) return { error: validated.error.issues[0]?.message ?? "Invalid input." };

  await prisma.taskComment.create({
    data: { taskId, authorId: session.employeeId, body: validated.data.body },
  });
  await notify(
    [task.createdById, task.project.ownerId, ...task.assigneeIds],
    { type: "TASK_COMMENT", title: `${session.name} commented on ${task.title}`, body: validated.data.body, link: `/tasks/${taskId}` },
    session.employeeId
  );

  revalidatePath(`/tasks/${taskId}`);
}
