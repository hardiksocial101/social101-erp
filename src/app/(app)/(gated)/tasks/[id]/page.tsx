import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DueDateForm, DueDecision } from "@/components/tasks/due-date-panel";
import { canRequestDue } from "@/lib/task-due";
import { CommentForm } from "@/components/tasks/comment-form";
import { TaskEditForm } from "@/components/tasks/task-edit-form";
import { projectScope, taskScope } from "@/lib/client-scope";
import { canOpen, requireModule } from "@/lib/access";
import { tagList } from "@/lib/work-tags";
import { TaskStatusSelect } from "@/components/tasks/task-status-select";
import { loadHints } from "@/lib/workload";
import { awayNotes, leaveBetween, shortRange } from "@/lib/availability";
import { prisma } from "@/lib/prisma";
import { canEditTaskDetails, canManageClients as canManageClientsRole, canUpdateTaskProgress } from "@/lib/permissions";
import { dateOnly, formatDate, formatDateTime } from "@/lib/date";
import { priorityVariant } from "@/lib/tasks";
import { humanize } from "@/lib/utils";

export default async function TaskDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireModule("tasks");

  const task = await prisma.task.findFirst({
    where: { id, AND: [taskScope(session)] },
    include: {
      project: { include: { client: true, members: { include: { employee: true } } } },
      assignees: { include: { employee: true } },
      comments: { orderBy: { createdAt: "asc" }, include: { author: true } },
      dueChanges: { orderBy: { createdAt: "desc" }, take: 20, include: { by: { select: { firstName: true, lastName: true } } } },
      socialPost: { select: { id: true, title: true, scheduledFor: true } },
    },
  });
  if (!task) notFound();
  const openProject = (await canOpen(session.role, "projects")) && Boolean(await prisma.project.count({ where: { id: task.projectId, AND: [projectScope(session)] } }));
  const away = await awayNotes();
  const hints = await loadHints(task.project.members.map((m) => m.employeeId));
  // Leave that falls between now and the due date eats into the time left for this task.
  const clashes = task.dueDate && task.status !== "DONE" && task.dueDate >= dateOnly() && task.assignees.length
    ? await leaveBetween(dateOnly(), task.dueDate, { employeeIds: task.assignees.map((a) => a.employeeId) })
    : [];

  const assigneeIds = task.assignees.map((a) => a.employeeId);
  const canEdit = canEditTaskDetails(session, task);
  const canProgress = canUpdateTaskProgress(session, { ...task, assigneeIds });
  const isAssignee = assigneeIds.includes(session.employeeId);
  const mayRequest = !isAssignee && task.status !== "DONE" && (await canRequestDue(session, task));
  const pending = task.dueChanges.find((c) => c.status === "PENDING");
  const dayValue = task.dueDate?.toISOString().slice(0, 10) ?? "";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <p className="text-sm text-neutral-500">
          {openProject ? (
          <Link href={`/projects/${task.projectId}`} className="hover:underline">
              {task.project.client.name} / {task.project.name}
            </Link>
          ) : (
            <span>{task.project.client.name} / {task.project.name}</span>
          )}
        </p>
        <h1 className="page-title">{task.title}</h1>
        <div className="mt-2 flex items-center gap-3">
          <Badge variant={priorityVariant(task.priority)}>{humanize(task.priority)}</Badge>
          {task.dueDate && <span className="text-sm text-neutral-500">Due {formatDate(task.dueDate)}</span>}
          <TaskStatusSelect taskId={task.id} status={task.status} disabled={!canProgress} />
        </div>
      </div>

      {clashes.length > 0 && (
        <p role="status" className="rounded-xl border border-warning/40 bg-[#fbf0d9] p-3 text-sm text-warning">
          Plan around leave: {clashes.map((c) => `${c.employee.firstName} is away ${shortRange(c.startDate, c.endDate)}`).join("; ")}.
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
        </CardHeader>
        <CardContent>
          {canEdit ? (
            <TaskEditForm
              taskId={task.id}
              members={task.project.members.map((m) => ({
                id: m.employeeId,
                label: `${m.employee.firstName} ${m.employee.lastName}${away.has(m.employeeId) ? ` · ${away.get(m.employeeId)}` : ""}${hints.has(m.employeeId) ? ` · ${hints.get(m.employeeId)}` : ""}`,
              }))}
              defaults={{
                title: task.title,
                description: task.description ?? "",
                priority: task.priority,
                nature: task.nature ?? "",
                jobRole: task.jobRole ?? "",
                tags: tagList(task.tags).join(", "),
                dueDate: task.dueDate?.toISOString().slice(0, 10) ?? "",
                estimateHours: task.estimateHours?.toString() ?? "",
                assigneeIds,
              }}
            />
          ) : (
            <div className="space-y-2 text-sm">
              <p className="text-neutral-700">{task.description || "No description."}</p>
              <p className="text-neutral-500">
                Assignees:{" "}
                {task.assignees.map((a) => `${a.employee.firstName} ${a.employee.lastName}`).join(", ") || "—"}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Due date</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-neutral-700">
            {task.dueDate ? `Due ${formatDate(task.dueDate)}` : "No due date."}
            {task.socialPost && (
              <>
                {" "}· for the post{" "}
                <Link href={`/content/${task.socialPost.id}`} className="underline">{task.socialPost.title}</Link> going out {formatDate(task.socialPost.scheduledFor)}
              </>
            )}
          </p>
          {pending && (
            <div role="status" className="rounded-xl border border-warning/40 bg-[#fbf0d9] p-3 text-sm">
              <p>
                <strong>{pending.by.firstName} {pending.by.lastName}</strong> asks for {formatDate(pending.toDue)}: {pending.reason}
              </p>
              {(isAssignee || canManageClientsRole(session.role)) && <DueDecision changeId={pending.id} />}
            </div>
          )}
          {isAssignee && task.status !== "DONE" && <DueDateForm taskId={task.id} mode="change" current={dayValue} />}
          {mayRequest && !pending && <DueDateForm taskId={task.id} mode="request" current={dayValue} />}
          {task.dueChanges.length > 0 && (
            <ul className="space-y-1.5 text-sm text-neutral-600">
              {task.dueChanges.map((c) => (
                <li key={c.id}>
                  <span className="text-neutral-400">{formatDate(c.createdAt)}</span> · {c.by.firstName} {c.kind === "REQUESTED" ? "asked for" : "moved it to"} {formatDate(c.toDue)}
                  {c.fromDue ? ` (was ${formatDate(c.fromDue)})` : ""}: {c.reason}
                  {c.status === "PENDING" && " · waiting for an answer"}
                  {c.status === "ACCEPTED" && " · accepted"}
                  {c.status === "DECLINED" && ` · declined${c.decisionNote ? `: ${c.decisionNote}` : ""}`}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Comments ({task.comments.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {task.comments.map((c) => (
            <div key={c.id} className="text-sm">
              <p className="font-medium text-neutral-900">
                {c.author.firstName} {c.author.lastName}{" "}
                <span className="font-normal text-neutral-400">{formatDateTime(c.createdAt)}</span>
              </p>
              <p className="text-neutral-700">{c.body}</p>
            </div>
          ))}
          {canProgress && <CommentForm taskId={task.id} />}
        </CardContent>
      </Card>
    </div>
  );
}
