import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireModule } from "@/lib/access";
import { SHORT_ROLE } from "@/lib/allocation";
import { dateOnly, formatDate } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { CREATIVE_ROLES, DEFAULT_TASK_HOURS, LOAD_LABEL, freeHours, loadStatus, percentOf, teamLoad, type PersonLoad } from "@/lib/workload";
import { cn } from "@/lib/utils";

type Search = { group?: string; person?: string };

const hours = (n: number) => `${Math.round(n * 10) / 10}h`;
const BAR: Record<string, string> = { OVER: "bg-destructive", BUSY: "bg-warning", FREE: "bg-success" };
const TEXT: Record<string, string> = { OVER: "text-destructive", BUSY: "text-warning", FREE: "text-success" };

function Bar({ load }: { load: { hours: number; capacity: number } }) {
  const percent = percentOf(load);
  const status = loadStatus(percent);
  return (
    <div className="min-w-32">
      <div className="h-2 overflow-hidden rounded-full bg-neutral-200" role="img" aria-label={`${hours(load.hours)} of ${hours(load.capacity)}, ${percent}%`}>
        <div className={cn("h-full rounded-full", BAR[status])} style={{ width: `${Math.min(percent, 100)}%` }} />
      </div>
      <p className="mt-1 text-xs text-neutral-500">
        {hours(load.hours)} of {hours(load.capacity)}
      </p>
    </div>
  );
}

function StatusBadge({ person }: { person: PersonLoad }) {
  if (person.week.capacity === 0) return <span className="text-xs text-neutral-500">Away this week</span>;
  const status = loadStatus(percentOf(person.week));
  return <span className={cn("text-sm font-medium", TEXT[status])}>{LOAD_LABEL[status]}</span>;
}

export default async function WorkloadPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireModule("workload");
  const search = await searchParams;
  const creative = search.group !== "all";

  const everyone = await teamLoad(creative ? { jobRoles: CREATIVE_ROLES } : {});
  const people = everyone.sort((a, b) => percentOf(b.week) - percentOf(a.week) || a.name.localeCompare(b.name));
  const picked = people.find((p) => p.id === search.person);
  const tasks = picked
    ? await prisma.task.findMany({
        where: { status: { not: "DONE" }, assignees: { some: { employeeId: picked.id } } },
        include: { project: { include: { client: { select: { name: true } } } } },
        orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
      })
    : [];
  const today = dateOnly();

  const groups = creative
    ? CREATIVE_ROLES.map((role) => ({ role, label: SHORT_ROLE[role] ?? role, best: people.filter((p) => p.jobRole === role && p.week.capacity > 0).sort((a, b) => freeHours(b.week) - freeHours(a.week)).slice(0, 3) })).filter((g) => g.best.length)
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Workload</h1>
        <p className="mt-1 max-w-3xl text-sm text-neutral-600">
          Each person&apos;s task hours due over the next 7 and 14 days (late tasks included), against the hours they can give to tasks, which is their shift less meetings and breaks, leave and holidays. A task
          with no estimate counts as {DEFAULT_TASK_HOURS} hours. Put an estimate on each task for a truer picture.
        </p>
      </div>

      <div className="flex gap-2">
        {[
          ["creative", "Creative team"],
          ["all", "Everyone"],
        ].map(([key, label]) => (
          <Link key={key} href={`/workload?group=${key}`} className={cn("rounded-full border px-3 py-1.5 text-sm", (key === "creative") === creative ? "border-primary bg-primary text-primary-foreground" : "hover:bg-neutral-100")}>
            {label}
          </Link>
        ))}
      </div>

      {groups.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {groups.map((g) => (
            <Card key={g.role}>
              <CardHeader>
                <CardTitle className="text-base">Give the next {g.label.toLowerCase()} task to</CardTitle>
              </CardHeader>
              <CardContent>
                <ol className="space-y-2 text-sm">
                  {g.best.map((p, i) => (
                    <li key={p.id} className="flex items-baseline justify-between gap-2">
                      <Link href={`/workload?group=${creative ? "creative" : "all"}&person=${p.id}`} className="font-medium hover:underline">
                        {i + 1}. {p.name}
                      </Link>
                      <span className="text-neutral-500">{hours(freeHours(p.week))} free</span>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardContent className="pt-6">
          {people.length === 0 ? (
            <p className="text-sm text-neutral-500">Nobody to show. Set each person&apos;s job role on their employee profile so they appear here.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Person</TableHead>
                  <TableHead>Open</TableHead>
                  <TableHead>Late</TableHead>
                  <TableHead>Next 7 days</TableHead>
                  <TableHead>Next 14 days</TableHead>
                  <TableHead>Free this week</TableHead>
                  <TableHead>Today&apos;s to-dos</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {people.map((p) => (
                  <TableRow key={p.id} className={p.id === picked?.id ? "bg-neutral-100" : undefined}>
                    <TableCell>
                      <Link href={`/workload?group=${creative ? "creative" : "all"}&person=${p.id}`} className="font-medium hover:underline">
                        {p.name}
                      </Link>
                      <p className="text-xs text-neutral-500">{p.jobRole ? SHORT_ROLE[p.jobRole] ?? p.designation : p.designation}</p>
                    </TableCell>
                    <TableCell>{p.openTasks}</TableCell>
                    <TableCell>{p.overdue > 0 ? <Badge variant="destructive">{p.overdue}</Badge> : "0"}</TableCell>
                    <TableCell>
                      <Bar load={p.week} />
                    </TableCell>
                    <TableCell>
                      <Bar load={p.fortnight} />
                    </TableCell>
                    <TableCell>{p.week.capacity ? hours(freeHours(p.week)) : "—"}</TableCell>
                    <TableCell>{p.todayItems.total ? `${p.todayItems.done}/${p.todayItems.total} done` : "—"}</TableCell>
                    <TableCell>
                      <StatusBadge person={p} />
                      {p.leaveDays > 0 && <p className="text-xs text-neutral-500">{p.leaveDays} leave {p.leaveDays === 1 ? "day" : "days"} in 14</p>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {picked && (
        <Card>
          <CardHeader>
            <CardTitle>{picked.name}&apos;s open tasks</CardTitle>
          </CardHeader>
          <CardContent>
            {tasks.length === 0 ? (
              <p className="text-sm text-neutral-500">Nothing open.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Task</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>Due</TableHead>
                    <TableHead>Estimate</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tasks.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell>
                        <Link href={`/tasks/${t.id}`} className="font-medium hover:underline">
                          {t.title}
                        </Link>
                      </TableCell>
                      <TableCell>{t.project.client.name}</TableCell>
                      <TableCell className={t.dueDate && t.dueDate < today ? "text-destructive" : undefined}>{t.dueDate ? formatDate(t.dueDate) : "No date"}</TableCell>
                      <TableCell>{t.estimateHours ? hours(t.estimateHours) : <span className="text-neutral-500">{hours(DEFAULT_TASK_HOURS)} assumed</span>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
