import { createProject } from "@/app/actions/projects";
import { ProjectForm } from "@/components/projects/project-form";
import { clientScope } from "@/lib/client-scope";
import { requireModule } from "@/lib/access";
import { requireRole } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

export default async function NewProjectPage({ searchParams }: { searchParams: Promise<{ clientId?: string }> }) {
  await requireModule("projects");
  const session = await requireRole(["ADMIN", "HR", "MANAGER"]);
  const { clientId } = await searchParams;

  const [clients, employees] = await Promise.all([
    prisma.client.findMany({ where: { status: { not: "CHURNED" }, AND: [clientScope(session)] }, orderBy: { name: "asc" } }),
    prisma.employee.findMany({
      where: { status: "ACTIVE" },
      orderBy: { firstName: "asc" },
      select: { id: true, firstName: true, lastName: true },
    }),
  ]);

  return (
    <div className="space-y-6">
      <h1 className="page-title">New project</h1>
      <ProjectForm
        action={createProject}
        clients={clients.map((c) => ({ id: c.id, label: c.name }))}
        employees={employees.map((e) => ({ id: e.id, label: `${e.firstName} ${e.lastName}` }))}
        defaults={{ clientId, ownerId: session.employeeId }}
        submitLabel="Create project"
      />
    </div>
  );
}
