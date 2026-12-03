import { notFound, redirect } from "next/navigation";
import { updateProject } from "@/app/actions/projects";
import { ProjectForm } from "@/components/projects/project-form";
import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { canManageProject } from "@/lib/permissions";

export default async function EditProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await verifySession();

  const [project, clients, employees] = await Promise.all([
    prisma.project.findUnique({ where: { id }, include: { members: true } }),
    prisma.client.findMany({ orderBy: { name: "asc" } }),
    prisma.employee.findMany({
      where: { status: "ACTIVE" },
      orderBy: { firstName: "asc" },
      select: { id: true, firstName: true, lastName: true },
    }),
  ]);
  if (!project) notFound();
  if (!canManageProject(session, project)) redirect(`/projects/${id}`);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-neutral-900">Edit {project.name}</h1>
      <ProjectForm
        action={updateProject.bind(null, id)}
        clients={clients.map((c) => ({ id: c.id, label: c.name }))}
        employees={employees.map((e) => ({ id: e.id, label: `${e.firstName} ${e.lastName}` }))}
        defaults={{
          clientId: project.clientId,
          name: project.name,
          description: project.description ?? "",
          status: project.status,
          startDate: project.startDate?.toISOString().slice(0, 10) ?? "",
          dueDate: project.dueDate?.toISOString().slice(0, 10) ?? "",
          ownerId: project.ownerId,
          memberIds: project.members.map((m) => m.employeeId),
        }}
        submitLabel="Save changes"
      />
    </div>
  );
}
