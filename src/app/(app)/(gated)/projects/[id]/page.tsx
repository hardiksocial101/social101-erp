import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NewTaskForm } from "@/components/tasks/new-task-form";
import { TaskStatusSelect } from "@/components/tasks/task-status-select";
import { projectScope } from "@/lib/client-scope";
import { requireModule } from "@/lib/access";
import { loadHints } from "@/lib/workload";
import { awayNotes } from "@/lib/availability";
import { prisma } from "@/lib/prisma";
import { canCreateTask, canManageProject, canUpdateTaskProgress } from "@/lib/permissions";
import { dateOnly, formatDate } from "@/lib/date";
import { dueBucket, priorityVariant } from "@/lib/tasks";
import { TaskStatus } from "@/lib/validations/task";
import { humanize } from "@/lib/utils";

export default async function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireModule("projects");
  const today = dateOnly();

  const project = await prisma.project.findFirst({
    where: { id, AND: [projectScope(session)] },
    include: {
      client: true,
      owner: true,
      members: { include: { employee: { select: { id: true, firstName: true, lastName: true } } } },
      tasks: {
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
        include: { assignees: { include: { employee: { select: { id: true, firstName: true, lastName: true } } } } },
      },
    },
  });
  if (!project) notFound();
  const away = await awayNotes();
  const hints = await loadHints(project.members.map((m) => m.employeeId));

  const memberIds = project.members.map((m) => m.employeeId);
  const canManage = canManageProject(session, project);
  const canAddTasks = canCreateTask(session, { ownerId: project.ownerId, memberIds });
  const done = project.tasks.filter((t) => t.status === "DONE").length;

  const tasks = project.tasks.map((t) => ({
    ...t,
    canUpdate: canUpdateTaskProgress(session, {
      createdById: t.createdById,
      project: { ownerId: project.ownerId },
      assigneeIds: t.assignees.map((a) => a.employeeId),
    }),
    bucket: dueBucket(t.dueDate, t.status, today),
    assigneeNames: t.assignees.map((a) => `${a.employee.firstName} ${a.employee.lastName}`).join(", "),
  }));

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="page-title">{project.name}</h1>
          <p className="text-sm text-neutral-500">
            <Link href={`/clients/${project.clientId}`} className="hover:underline">
              {project.client.name}
            </Link>{" "}
            · owner {project.owner.firstName} {project.owner.lastName} · {done}/{tasks.length} tasks done
            {project.dueDate && ` · due ${formatDate(project.dueDate)}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={project.status === "ACTIVE" ? "default" : "secondary"}>
            {humanize(project.status)}
          </Badge>
          {canManage && (
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link href={`/projects/${project.id}/edit`}>Edit</Link>}
            />
          )}
        </div>
      </div>

      {project.description && <p className="max-w-2xl text-sm text-neutral-600">{project.description}</p>}

      {canAddTasks && (
        <Card>
          <CardHeader>
            <CardTitle>Add a task</CardTitle>
          </CardHeader>
          <CardContent>
            <NewTaskForm
              projectId={project.id}
              members={project.members.map((m) => ({
                id: m.employeeId,
                label: `${m.employee.firstName} ${m.employee.lastName}${away.has(m.employeeId) ? ` · ${away.get(m.employeeId)}` : ""}${hints.has(m.employeeId) ? ` · ${hints.get(m.employeeId)}` : ""}`,
              }))}
            />
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="list">
        <TabsList>
          <TabsTrigger value="list">List</TabsTrigger>
          <TabsTrigger value="board">Board</TabsTrigger>
        </TabsList>

        <TabsContent value="list">
          <div className="overflow-hidden rounded-2xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Task</TableHead>
                  <TableHead>Assignees</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Due</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tasks.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium">
                      <Link href={`/tasks/${t.id}`} className="hover:underline">
                        {t.title}
                      </Link>
                    </TableCell>
                    <TableCell className="text-neutral-500">{t.assigneeNames || "—"}</TableCell>
                    <TableCell>
                      <Badge variant={priorityVariant(t.priority)}>{humanize(t.priority)}</Badge>
                    </TableCell>
                    <TableCell className={t.bucket === "overdue" ? "text-destructive" : undefined}>
                      {t.dueDate ? formatDate(t.dueDate) : "—"}
                    </TableCell>
                    <TableCell>
                      <TaskStatusSelect taskId={t.id} status={t.status} disabled={!t.canUpdate} />
                    </TableCell>
                  </TableRow>
                ))}
                {tasks.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-sm text-neutral-500">
                      No tasks yet.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="board">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {TaskStatus.map((status) => {
              const column = tasks.filter((t) => t.status === status);
              return (
                <div key={status} className="space-y-3 rounded-2xl bg-muted p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                    {status.replace("_", " ")} ({column.length})
                  </p>
                  {column.map((t) => (
                    <Card key={t.id} size="sm">
                      <CardContent className="space-y-2">
                        <Link href={`/tasks/${t.id}`} className="text-sm font-medium text-neutral-900 hover:underline">
                          {t.title}
                        </Link>
                        <div className="flex items-center gap-2">
                          <Badge variant={priorityVariant(t.priority)}>{humanize(t.priority)}</Badge>
                          {t.dueDate && (
                            <span className={`text-xs ${t.bucket === "overdue" ? "text-destructive" : "text-neutral-500"}`}>
                              {formatDate(t.dueDate)}
                            </span>
                          )}
                        </div>
                        {t.assigneeNames && <p className="text-xs text-neutral-500">{t.assigneeNames}</p>}
                        <TaskStatusSelect taskId={t.id} status={t.status} disabled={!t.canUpdate} />
                      </CardContent>
                    </Card>
                  ))}
                </div>
              );
            })}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
