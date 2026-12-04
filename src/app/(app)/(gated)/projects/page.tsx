import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { projectScope } from "@/lib/client-scope";
import { requireModule } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { canManageClients } from "@/lib/permissions";
import { formatDate } from "@/lib/date";
import { ProjectStatus } from "@/lib/validations/project";
import { humanize } from "@/lib/utils";

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const session = await requireModule("projects");
  const { status } = await searchParams;
  const activeFilter = (ProjectStatus as readonly string[]).includes(status ?? "") ? status : undefined;

  const projects = await prisma.project.findMany({
    where: { ...(activeFilter && { status: activeFilter }), AND: [projectScope(session)] },
    include: {
      client: { select: { name: true } },
      owner: { select: { firstName: true, lastName: true } },
      tasks: { select: { status: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Projects</h1>
          <p className="text-sm text-neutral-500">{projects.length} projects</p>
        </div>
        {canManageClients(session.role) && (
          <Button nativeButton={false} render={<Link href="/projects/new">New project</Link>} />
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {[undefined, ...ProjectStatus].map((s) => (
          <Link
            key={s ?? "all"}
            href={s ? `/projects?status=${s}` : "/projects"}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
              s === activeFilter
                ? "border-primary bg-primary text-white"
                : "border-neutral-200 bg-card text-neutral-600 hover:bg-neutral-100"
            }`}
          >
            {s ? humanize(s) : "All"}
          </Link>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Project</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Owner</TableHead>
              <TableHead>Progress</TableHead>
              <TableHead>Due</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {projects.map((p) => {
              const done = p.tasks.filter((t) => t.status === "DONE").length;
              return (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">
                    <Link href={`/projects/${p.id}`} className="hover:underline">
                      {p.name}
                    </Link>
                  </TableCell>
                  <TableCell>{p.client.name}</TableCell>
                  <TableCell>
                    {p.owner.firstName} {p.owner.lastName}
                  </TableCell>
                  <TableCell>
                    {done}/{p.tasks.length}
                  </TableCell>
                  <TableCell>{p.dueDate ? formatDate(p.dueDate) : "—"}</TableCell>
                  <TableCell>
                    <Badge variant={p.status === "ACTIVE" ? "default" : "secondary"}>
                      {humanize(p.status)}
                    </Badge>
                  </TableCell>
                </TableRow>
              );
            })}
            {projects.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-sm text-neutral-500">
                  No projects found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
