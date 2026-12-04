import Link from "next/link";
import { selectClass } from "@/components/agency/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { clientScope, taskScope } from "@/lib/client-scope";
import { requireModule } from "@/lib/access";
import { JOB_LABEL, JobRole } from "@/lib/agency";
import { dateOnly, formatDate } from "@/lib/date";
import { peopleOptions } from "@/lib/pickers";
import { prisma } from "@/lib/prisma";
import { priorityVariant } from "@/lib/tasks";
import { humanize } from "@/lib/utils";
import { TaskPriority, TaskStatus } from "@/lib/validations/task";
import { tagList, TaskNature } from "@/lib/work-tags";

type Search = Partial<Record<"q" | "status" | "priority" | "nature" | "role" | "tag" | "who" | "client" | "from" | "to", string>>;

export default async function TaskSearchPage({ searchParams }: { searchParams: Promise<Search> }) {
  const session = await requireModule("tasks");
  const s = await searchParams;
  const day = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v) : undefined);
  const q = s.q?.trim().slice(0, 100);
  const tag = s.tag?.trim().toLowerCase().replace(/^#/, "").slice(0, 30);

  const [tasks, people, clients] = await Promise.all([
    prisma.task.findMany({
      where: {
        AND: [taskScope(session)],
        ...(q && { OR: [{ title: { contains: q } }, { description: { contains: q } }, { tags: { contains: q.toLowerCase() } }, { project: { name: { contains: q } } }] }),
        ...(s.status === "OPEN" ? { status: { not: "DONE" } } : s.status && { status: s.status }),
        ...(s.priority && { priority: s.priority }),
        ...(s.nature && { nature: s.nature }),
        ...(s.role && { jobRole: s.role }),
        ...(tag && { tags: { contains: `,${tag},` } }),
        ...(s.who && { assignees: { some: { employeeId: s.who } } }),
        ...(s.client && { project: { clientId: s.client } }),
        ...((day(s.from) || day(s.to)) && { dueDate: { gte: day(s.from), lte: day(s.to) } }),
      },
      include: { project: { include: { client: { select: { name: true } } } }, assignees: { include: { employee: true } } },
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
      take: 200,
    }),
    peopleOptions(),
    prisma.client.findMany({ where: clientScope(session), select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const today = dateOnly();
  const pick = (name: keyof Search, label: string, options: [string, string][]) => (
    <select name={name} defaultValue={s[name] ?? ""} aria-label={label} className={selectClass}>
      <option value="">{label}: any</option>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );

  return (
    <div className="space-y-6">
      <div>
        <Link href="/tasks" className="eyebrow hover:underline">My tasks</Link>
        <h1 className="page-title mt-1">Search tasks</h1>
      </div>
      <Card>
        <CardContent>
          <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input name="q" defaultValue={s.q} placeholder="Words in title, notes or project" aria-label="Search words" className="sm:col-span-2" />
            <Input name="tag" defaultValue={s.tag} placeholder="Tag" aria-label="Tag" />
            {pick("status", "Status", [["OPEN", "Not done"], ...TaskStatus.map((x) => [x, humanize(x)] as [string, string])])}
            {pick("nature", "Nature", TaskNature.map((x) => [x, humanize(x)]))}
            {pick("role", "Role", JobRole.map((x) => [x, JOB_LABEL[x]]))}
            {pick("priority", "Priority", TaskPriority.map((x) => [x, humanize(x)]))}
            {pick("who", "Person", people.map((p) => [p.id, p.label]))}
            {pick("client", "Client", clients.map((c) => [c.id, c.name]))}
            <Input name="from" type="date" defaultValue={s.from} aria-label="Due from" />
            <Input name="to" type="date" defaultValue={s.to} aria-label="Due to" />
            <div className="flex gap-2">
              <Button type="submit">Search</Button>
              <Button variant="ghost" nativeButton={false} render={<Link href="/tasks/search">Clear</Link>} />
            </div>
          </form>
        </CardContent>
      </Card>
      <p className="text-sm text-neutral-500">{tasks.length === 200 ? "Showing the first 200." : `${tasks.length} found.`}</p>
      <div className="space-y-2">
        {tasks.map((t) => (
          <Link key={t.id} href={`/tasks/${t.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 hover:bg-accent/50">
            <div className="min-w-0">
              <p className="text-sm font-semibold break-words">{t.title}</p>
              <p className="text-xs text-neutral-500">
                {t.project.client.name} / {t.project.name}
                {t.assignees.length > 0 && ` · ${t.assignees.map((a) => a.employee.firstName).join(", ")}`}
                {t.nature && ` · ${humanize(t.nature)}`}
                {t.jobRole && ` · ${JOB_LABEL[t.jobRole as JobRole]}`}
              </p>
              {t.tags && <p className="mt-1 flex flex-wrap gap-1">{tagList(t.tags).map((x) => <span key={x} className="rounded-full bg-muted px-2 text-xs">#{x}</span>)}</p>}
            </div>
            <div className="flex items-center gap-2">
              {t.dueDate && <span className={`text-xs ${t.dueDate < today && t.status !== "DONE" ? "font-semibold text-destructive" : "text-neutral-500"}`}>{formatDate(t.dueDate)}</span>}
              <Badge variant={priorityVariant(t.priority)}>{humanize(t.priority)}</Badge>
              <Badge variant="secondary">{humanize(t.status)}</Badge>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
