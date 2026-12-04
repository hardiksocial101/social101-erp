import { completeReminder, createReminder, deleteReminder } from "@/app/actions/workplace";
import { ActionForm } from "@/components/agency/action-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { formatDateTime } from "@/lib/date";
import { toIstInput } from "@/lib/ist";
import { peopleOptions } from "@/lib/pickers";
import { prisma } from "@/lib/prisma";

export default async function RemindersPage() {
  const session = await requireModule("reminders");
  const me = session.employeeId;
  const [mine, set, people] = await Promise.all([
    prisma.reminder.findMany({ where: { assigneeId: me, doneAt: null }, include: { createdBy: true }, orderBy: { dueAt: "asc" } }),
    prisma.reminder.findMany({ where: { createdById: me, assigneeId: { not: me } }, include: { assignee: true }, orderBy: { dueAt: "desc" }, take: 50 }),
    peopleOptions(),
  ]);
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 86_400_000);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="page-title">Reminders</h1>
        <p className="text-sm text-neutral-500">For yourself or a colleague. They arrive as a notification when due.</p>
      </div>
      <Card>
        <CardHeader><CardTitle>For me ({mine.length})</CardTitle></CardHeader>
        <CardContent>
          {mine.length === 0 && <p className="text-sm text-neutral-500">Nothing pending.</p>}
          <ul className="divide-y">
            {mine.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold break-words">{r.title}</p>
                  <p className={`text-xs ${r.dueAt <= now ? "font-semibold text-destructive" : "text-neutral-500"}`}>
                    {formatDateTime(r.dueAt)}{r.createdById !== me && ` · from ${r.createdBy.firstName}`}
                  </p>
                  {r.note && <p className="text-neutral-600">{r.note}</p>}
                </div>
                <form action={completeReminder.bind(null, r.id)}><Button type="submit" size="sm" variant="outline">Done</Button></form>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>New reminder</CardTitle></CardHeader>
        <CardContent>
          <ActionForm action={createReminder} submit="Set reminder" resetKey={mine.length + set.length} fields={[
            { name: "title", label: "Remind about", required: true, wide: true },
            { name: "assigneeId", label: "Who", type: "select", options: [[me, "Myself"], ["everyone", "Everyone"], ...people.filter((p) => p.id !== me).map((p) => [p.id, p.label] as [string, string])] },
            { name: "dueAt", label: "When (India time)", type: "datetime-local", required: true, defaultValue: toIstInput(tomorrow) },
            { name: "note", label: "Note", wide: true },
          ]} />
        </CardContent>
      </Card>
      {set.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Set for others</CardTitle></CardHeader>
          <CardContent>
            <ul className="divide-y">
              {set.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                  <span>{r.assignee.firstName} {r.assignee.lastName} · {r.title} <span className="text-xs text-neutral-500">({formatDateTime(r.dueAt)})</span></span>
                  <span className="flex items-center gap-2">
                    <span className="text-xs text-neutral-500">{r.doneAt ? "Done" : "Pending"}</span>
                    <form action={deleteReminder.bind(null, r.id)}><Button type="submit" size="xs" variant="ghost">Delete</Button></form>
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
