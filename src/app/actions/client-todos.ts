"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireModule } from "@/lib/access";
import { clientAccess } from "@/lib/client-access";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { TaskPriority } from "@/lib/validations/task";

export type ClientTaskState = { error?: string; ok?: boolean } | undefined;

const Input = z.object({
  title: z.string().trim().min(1, { message: "Say what needs doing." }).max(200),
  assigneeId: z.string().min(1, { message: "Choose who does it." }),
  projectId: z.string().optional(),
  priority: z.enum(TaskPriority),
  dueDate: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).optional(),
  estimateHours: z.union([z.literal(""), z.string().regex(/^\d{1,3}(\.\d)?$/, { message: "Estimate is a number of hours, such as 2 or 1.5." })]).optional(),
});

const GENERAL_PROJECT = "General work";

/** Gives a client's task to someone on their team, in one step. It goes in the chosen project, or in "General work". */
export async function addClientTask(clientId: string, _state: ClientTaskState, formData: FormData): Promise<ClientTaskState> {
  const session = await requireModule("tasks");
  const access = await clientAccess(session, clientId);
  if (!access?.canWork) return { error: "You can't add work for this client." };
  const input = Input.safeParse(Object.fromEntries(formData));
  if (!input.success) return { error: input.error.issues[0]?.message ?? "Invalid input." };

  const team = new Set([access.client.teamLeaderId, access.client.accountManagerId, ...access.client.allocations.map((a) => a.employeeId)].filter((id): id is string => Boolean(id)));
  if (!team.has(input.data.assigneeId)) return { error: "Choose someone on this client's team." };
  const assignee = await prisma.employee.findFirst({ where: { id: input.data.assigneeId, status: { not: "EXITED" } }, select: { id: true } });
  if (!assignee) return { error: "That person has left." };

  let project = input.data.projectId ? await prisma.project.findFirst({ where: { id: input.data.projectId, clientId, status: { not: "COMPLETED" } } }) : null;
  if (input.data.projectId && !project) return { error: "That project isn't open." };
  project ??=
    (await prisma.project.findFirst({ where: { clientId, name: GENERAL_PROJECT, status: { not: "COMPLETED" } } })) ??
    (await prisma.project.create({ data: { clientId, name: GENERAL_PROJECT, description: "One-off work for this client that isn't part of a bigger project.", status: "ACTIVE", ownerId: access.client.teamLeaderId ?? access.client.accountManagerId ?? session.employeeId } }));

  await prisma.projectMember.upsert({ where: { projectId_employeeId: { projectId: project.id, employeeId: assignee.id } }, update: {}, create: { projectId: project.id, employeeId: assignee.id } });
  const task = await prisma.task.create({
    data: {
      projectId: project.id,
      title: input.data.title,
      priority: input.data.priority,
      dueDate: input.data.dueDate ? new Date(input.data.dueDate) : null,
      estimateHours: input.data.estimateHours ? Number(input.data.estimateHours) : null,
      createdById: session.employeeId,
      assignees: { create: { employeeId: assignee.id } },
    },
  });
  await notify([assignee.id], { type: "TASK_ASSIGNED", title: "You were assigned a task", body: `${task.title} · ${access.client.name}`, link: `/tasks/${task.id}` }, session.employeeId);

  revalidatePath(`/clients/${clientId}/todos`);
  revalidatePath("/tasks");
  revalidatePath("/workload");
  return { ok: true };
}
