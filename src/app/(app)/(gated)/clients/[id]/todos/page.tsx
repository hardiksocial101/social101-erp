import Link from "next/link";
import { notFound } from "next/navigation";
import { ClientHeader } from "@/components/agency/client-header";
import { ClientTaskForm } from "@/components/agency/client-task-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { clientAccess } from "@/lib/client-access";
import { verifySession } from "@/lib/dal";
import { dateOnly, formatDate } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { loadHints } from "@/lib/workload";
import { cn, humanize } from "@/lib/utils";

const nameOf = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`;

/** Everything going on for one client, person by person: open tasks, and to-dos people tagged to the client. */
export default async function ClientTodosPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("tasks");
  const { id } = await params;
  const session = await verifySession();
  const a = await clientAccess(session, id);
  if (!a) notFound();
  const today = dateOnly();

  const [tasks, items, projects] = await Promise.all([
    prisma.task.findMany({
      where: { status: { not: "DONE" }, project: { clientId: id } },
      include: { project: { select: { name: true } }, assignees: { include: { employee: { select: { id: true, firstName: true, lastName: true } } } }, todoItems: { where: { todoList: { date: today } }, select: { id: true } } },
      orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
    }),
    prisma.dailyTodoItem.findMany({
      where: { taskId: null, clientId: id, todoList: { date: today } },
      include: { todoList: { select: { employee: { select: { id: true, firstName: true, lastName: true } } } } },
      orderBy: [{ completed: "asc" }, { order: "asc" }],
    }),
    prisma.project.findMany({ where: { clientId: id, status: { not: "COMPLETED" } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  const teamIds = [...new Set([a.client.teamLeaderId, a.client.accountManagerId, ...a.client.allocations.map((x) => x.employeeId)].filter((v): v is string => Boolean(v)))];
  const team = await prisma.employee.findMany({ where: { id: { in: teamIds }, status: { not: "EXITED" } }, select: { id: true, firstName: true, lastName: true }, orderBy: { firstName: "asc" } });
  const hints = await loadHints(team.map((t) => t.id));

  // Group by person; a task with several assignees shows under each.
  type Person = { name: string; tasks: typeof tasks; items: typeof items };
  const byPerson = new Map<string, Person>();
  const slot = (pid: string, name: string) => byPerson.get(pid) ?? (byPerson.set(pid, { name, tasks: [], items: [] }), byPerson.get(pid)!);
  for (const t of tasks) {
    if (!t.assignees.length) slot("none", "Not assigned").tasks.push(t);
    for (const as of t.assignees) slot(as.employeeId, nameOf(as.employee)).tasks.push(t);
  }
  for (const i of items) slot(i.todoList.employee.id, nameOf(i.todoList.employee)).items.push(i);
  const people = [...byPerson.entries()].sort(([ka, a1], [kb, b1]) => (ka === "none" ? 1 : kb === "none" ? -1 : b1.tasks.length - a1.tasks.length || a1.name.localeCompare(b1.name)));

  return (
    <div className="max-w-4xl space-y-6">
      <ClientHeader clientId={id} name={a.client.name} active="/todos" />

      {a.canWork && team.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Give a task for {a.client.name}</CardTitle>
          </CardHeader>
          <CardContent>
            <ClientTaskForm clientId={id} people={team.map((t) => ({ id: t.id, label: `${nameOf(t)}${hints.has(t.id) ? ` · ${hints.get(t.id)}` : ""}` }))} projects={projects} />
          </CardContent>
        </Card>
      )}
      {a.canWork && team.length === 0 && <p className="text-sm text-neutral-500">Allocate people to this client on the Team tab to give them tasks here.</p>}

      {people.length === 0 ? (
        <p className="text-sm text-neutral-500">Nothing open for this client.</p>
      ) : (
        people.map(([pid, person]) => (
          <Card key={pid}>
            <CardHeader>
              <CardTitle className="text-base">
                {person.name} <span className="text-sm font-normal text-neutral-500">· {person.tasks.length} open {person.tasks.length === 1 ? "task" : "tasks"}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <ul className="divide-y text-sm">
                {person.tasks.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                    <span>
                      <Link href={`/tasks/${t.id}`} className="font-medium hover:underline">{t.title}</Link>
                      <span className="text-neutral-500"> · {t.project.name} · {humanize(t.status)}</span>
                      {t.todoItems.length > 0 && <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-xs">in today&apos;s plan</span>}
                    </span>
                    <span className={cn("whitespace-nowrap", t.dueDate && t.dueDate < today ? "font-medium text-destructive" : "text-neutral-500")}>
                      {t.dueDate ? `${t.dueDate < today ? "Overdue · " : ""}${formatDate(t.dueDate)}` : "No date"}
                      {t.estimateHours ? ` · ${t.estimateHours}h` : ""}
                    </span>
                  </li>
                ))}
              </ul>
              {person.items.length > 0 && (
                <div>
                  <p className="mb-1 text-xs font-semibold tracking-wide text-neutral-500 uppercase">To-dos today</p>
                  <ul className="space-y-1 text-sm">
                    {person.items.map((i) => (
                      <li key={i.id} className={i.completed ? "text-neutral-400 line-through" : undefined}>
                        {i.completed ? "✓" : "○"} {i.description}
                        {i.carriedFrom && !i.completed ? <span className="text-neutral-500"> · carried from {formatDate(i.carriedFrom)}</span> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
