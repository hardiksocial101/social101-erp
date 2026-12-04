"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireModule } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { canManageClients, canManageProject } from "@/lib/permissions";
import { ProjectFormSchema } from "@/lib/validations/project";

export type ProjectActionState = { error?: string } | undefined;

function parseProjectForm(formData: FormData) {
  return ProjectFormSchema.safeParse({
    clientId: formData.get("clientId"),
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    status: formData.get("status"),
    startDate: formData.get("startDate") ?? "",
    dueDate: formData.get("dueDate") ?? "",
    ownerId: formData.get("ownerId"),
  });
}

function projectData(data: NonNullable<ReturnType<typeof parseProjectForm>["data"]>) {
  return {
    clientId: data.clientId,
    name: data.name,
    description: data.description || null,
    status: data.status,
    startDate: data.startDate ? new Date(data.startDate) : null,
    dueDate: data.dueDate ? new Date(data.dueDate) : null,
    ownerId: data.ownerId,
  };
}

export async function createProject(_state: ProjectActionState, formData: FormData): Promise<ProjectActionState> {
  const session = await requireModule("projects");
  if (!canManageClients(session.role)) return { error: "Only managers, HR or admins can create projects." };

  const validated = parseProjectForm(formData);
  if (!validated.success) return { error: validated.error.issues[0]?.message ?? "Invalid input." };

  const memberIds = Array.from(new Set([...formData.getAll("memberIds").map(String), validated.data.ownerId]));

  const project = await prisma.project.create({
    data: {
      ...projectData(validated.data),
      members: { create: memberIds.map((employeeId) => ({ employeeId })) },
    },
  });

  revalidatePath("/projects");
  redirect(`/projects/${project.id}`);
}

export async function updateProject(
  projectId: string,
  _state: ProjectActionState,
  formData: FormData
): Promise<ProjectActionState> {
  const session = await requireModule("projects");
  const existing = await prisma.project.findUnique({ where: { id: projectId } });
  if (!existing) return { error: "Project not found." };
  if (!canManageProject(session, existing)) return { error: "You can't edit this project." };

  const validated = parseProjectForm(formData);
  if (!validated.success) return { error: validated.error.issues[0]?.message ?? "Invalid input." };

  const memberIds = Array.from(new Set([...formData.getAll("memberIds").map(String), validated.data.ownerId]));

  await prisma.$transaction(async (tx) => {
    await tx.project.update({ where: { id: projectId }, data: projectData(validated.data) });
    await tx.projectMember.deleteMany({ where: { projectId } });
    await tx.projectMember.createMany({ data: memberIds.map((employeeId) => ({ projectId, employeeId })) });
  });

  revalidatePath("/projects");
  revalidatePath(`/projects/${projectId}`);
  redirect(`/projects/${projectId}`);
}
