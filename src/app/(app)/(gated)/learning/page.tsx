import Link from "next/link";
import { saveModule } from "@/app/actions/learning";
import { ActionForm } from "@/components/agency/action-form";
import { ProgressBar } from "@/components/agency/ui";
import { moduleFields } from "@/components/learning/module-fields";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { JOB_LABEL, JobRole } from "@/lib/agency";
import { canManageLearning, LEARNING_CATEGORIES, LEARNING_LABEL, myModules } from "@/lib/learning";
import { prisma } from "@/lib/prisma";

export default async function LearningPage() {
  const session = await requireModule("learning");
  const manage = canManageLearning(session.role);
  const { modules } = await myModules(session.employeeId);
  const unread = await prisma.documentIssue.count({ where: { employeeId: session.employeeId, revokedAt: null, acknowledgedAt: null, document: { requiresAck: true } } });

  const all = manage
    ? await prisma.learningModule.findMany({ include: { lessons: { select: { id: true, progress: { select: { employeeId: true } } } } }, orderBy: [{ published: "asc" }, { title: "asc" }] })
    : [];
  const people = manage ? await prisma.employee.findMany({ where: { status: { not: "EXITED" } }, orderBy: { firstName: "asc" } }) : [];
  const required = all.filter((m) => m.published && m.required && m.lessons.length);

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="page-title">Learning</h1>
        <p className="text-sm text-neutral-500">Onboarding, how we work (SOPs) and training videos.</p>
      </div>
      <p className="text-sm">
        <Link href="/documents" className="font-semibold text-primary hover:underline">Letters and documents issued to you</Link>
        {unread > 0 && <span className="ml-2 text-destructive">{unread} waiting for your acknowledgement</span>}
        <span className="mx-2 text-neutral-400">·</span>
        <Link href="/resources" className="font-semibold text-primary hover:underline">Team links</Link>
      </p>

      {modules.length === 0 && <p className="text-sm text-neutral-500">Nothing has been published for you yet.</p>}
      {LEARNING_CATEGORIES.map(([key, label]) => {
        const list = modules.filter((m) => m.category === key);
        if (!list.length) return null;
        return (
          <section key={key} className="space-y-3">
            <h2 className="text-lg font-semibold">{label}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {list.map((m) => (
                <Link key={m.id} href={`/learning/${m.id}`} className="block rounded-2xl border bg-card p-4 transition-colors hover:bg-accent">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold break-words">{m.title}</p>
                    {m.total > 0 && m.done === m.total ? <Badge variant="secondary">Done</Badge> : m.required && <Badge>Required</Badge>}
                  </div>
                  {m.summary && <p className="mt-1 line-clamp-2 text-sm text-neutral-600">{m.summary}</p>}
                  <p className="mt-3 mb-1 text-xs text-neutral-500">{m.done} of {m.total} lessons</p>
                  {m.total > 0 && <ProgressBar done={m.done} total={m.total} />}
                </Link>
              ))}
            </div>
          </section>
        );
      })}

      {manage && (
        <>
          <Card>
            <CardHeader><CardTitle>All modules</CardTitle></CardHeader>
            <CardContent>
              {all.length === 0 ? <p className="text-sm text-neutral-500">No modules yet. Create the first one below.</p> : (
                <ul className="divide-y text-sm">
                  {all.map((m) => (
                    <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <Link href={`/learning/${m.id}`} className="font-medium text-primary hover:underline">{m.title}</Link>
                      <span className="text-xs text-neutral-500">{LEARNING_LABEL[m.category]} · {m.jobRole ? JOB_LABEL[m.jobRole as JobRole] : "Everyone"} · {m.lessons.length} lessons · {m.published ? "Published" : "Draft"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          {required.length > 0 && (
            <Card>
              <CardHeader><CardTitle>Team progress on required modules</CardTitle></CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-xs text-neutral-500"><th className="py-2 pr-3 font-medium">Person</th>{required.map((m) => <th key={m.id} className="pr-3 font-medium">{m.title}</th>)}</tr></thead>
                  <tbody className="divide-y">
                    {people.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 pr-3 font-medium whitespace-nowrap">{p.firstName} {p.lastName}</td>
                        {required.map((m) => {
                          if (m.jobRole && m.jobRole !== p.jobRole) return <td key={m.id} className="pr-3 text-neutral-400">—</td>;
                          const done = m.lessons.filter((l) => l.progress.some((x) => x.employeeId === p.id)).length;
                          return <td key={m.id} className={done === m.lessons.length ? "pr-3 font-semibold text-success" : "pr-3"}>{done === m.lessons.length ? "Done" : `${done} of ${m.lessons.length}`}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader><CardTitle>New module</CardTitle></CardHeader>
            <CardContent><ActionForm action={saveModule.bind(null, null)} submit="Create module" fields={moduleFields()} /></CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
