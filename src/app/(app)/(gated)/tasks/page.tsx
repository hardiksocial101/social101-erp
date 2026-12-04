import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TaskStatusSelect } from "@/components/tasks/task-status-select";
import { requireModule } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { dateOnly, formatDate } from "@/lib/date";
import { dueBucket, priorityVariant, type DueBucket } from "@/lib/tasks";
import { humanize } from "@/lib/utils";

const SECTIONS: { key: DueBucket; title: string }[] = [
  { key: "overdue", title: "Overdue" },
  { key: "today", title: "Due today" },
  { key: "upcoming", title: "Upcoming" },
  { key: "none", title: "No due date" },
];

export default async function MyTasksPage() {
  const session = await requireModule("tasks");
  const today = dateOnly();

  const tasks = await prisma.task.findMany({
    where: { status: { not: "DONE" }, assignees: { some: { employeeId: session.employeeId } } },
    include: { project: { include: { client: { select: { name: true } } } } },
    orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
  });

  const grouped = SECTIONS.map((s) => ({
    ...s,
    tasks: tasks.filter((t) => dueBucket(t.dueDate, t.status, today) === s.key),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">My tasks</h1>
        <p className="text-sm text-neutral-500">{tasks.length} open tasks assigned to you</p>
      </div>

      <Link href="/tasks/search" className="inline-block text-sm font-semibold text-primary hover:underline">Search all tasks by tag, role, client and more →</Link>

      {tasks.length === 0 && <p className="text-sm text-neutral-500">Nothing assigned to you right now.</p>}

      {grouped
        .filter((g) => g.tasks.length > 0)
        .map((g) => (
          <Card key={g.key}>
            <CardHeader>
              <CardTitle
                className={`text-sm font-medium ${g.key === "overdue" ? "text-destructive" : "text-neutral-500"}`}
              >
                {g.title} ({g.tasks.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {g.tasks.map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-4 border-b border-neutral-100 pb-3 last:border-0 last:pb-0">
                  <div>
                    <Link href={`/tasks/${t.id}`} className="text-sm font-medium text-neutral-900 hover:underline">
                      {t.title}
                    </Link>
                    <p className="text-xs text-neutral-500">
                      {t.project.client.name} / {t.project.name}
                      {t.dueDate && ` · ${formatDate(t.dueDate)}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge variant={priorityVariant(t.priority)}>{humanize(t.priority)}</Badge>
                    <TaskStatusSelect taskId={t.id} status={t.status} />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
    </div>
  );
}
