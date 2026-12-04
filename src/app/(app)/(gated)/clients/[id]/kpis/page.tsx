import { notFound } from "next/navigation";
import { addStarterKpis } from "@/app/actions/kpis";
import { KpiBoard } from "@/components/agency/kpi-board";
import { ProgressList } from "@/components/agency/progress-list";
import { ClientHeader } from "@/components/agency/client-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { JOB_LABEL, JobRole } from "@/lib/agency";
import { clientAccess } from "@/lib/client-access";
import { monthKey } from "@/lib/content";
import { verifySession } from "@/lib/dal";
import { dateOnly, formatDate } from "@/lib/date";
import { deliverableProgress } from "@/lib/deliverables";
import { achievement } from "@/lib/kpis";
import { prisma } from "@/lib/prisma";
import { RATING_FACES, RATING_FIELDS } from "@/lib/ratings";

export default async function ClientKpiPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("clients", "kpis");
  const { id } = await params;
  const a = await clientAccess(await verifySession(), id);
  if (!a || !a.canWork) notFound();

  const [kpis, ratings, team, deliverables] = await Promise.all([
    prisma.kpi.findMany({ where: { clientId: id }, include: { values: { orderBy: { periodStart: "desc" }, take: 6 } }, orderBy: { name: "asc" } }),
    prisma.clientRating.findMany({ where: { clientId: id }, orderBy: { weekStart: "desc" }, take: 8 }),
    prisma.clientAllocation.findMany({ where: { clientId: id }, include: { employee: true }, orderBy: { jobRole: "asc" } }),
    deliverableProgress(monthKey(dateOnly()), id),
  ]);
  // Each person answers for the latest figure of the KPIs assigned to their function.
  const latest = (role: string) => kpis.filter((k) => k.jobRole === role && k.values[0]).map((k) => Math.min(achievement(k.values[0].value, k.target, k.lowerIsBetter), 100));

  return (
    <div className="space-y-6">
      <ClientHeader clientId={id} name={a.client.name} active="/kpis" />
      {a.canSetUp && (
        <form action={addStarterKpis.bind(null, id)} className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="sm" variant="outline">Add the usual KPIs for their services</Button>
          <span className="text-xs text-neutral-500">Then set each target to what was promised.</span>
        </form>
      )}
      <KpiBoard clientId={id} kpis={kpis} canDefine={a.canSetUp} canRecord={a.canWork} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Delivery this month</CardTitle></CardHeader>
          <CardContent>{deliverables.length ? <ProgressList rows={deliverables} canRecord={false} /> : <p className="text-sm text-neutral-500">No deliverables set.</p>}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Team accountability</CardTitle></CardHeader>
          <CardContent>
            {team.length === 0 ? <p className="text-sm text-neutral-500">No team allocated yet.</p> : (
              <ul className="divide-y text-sm">
                {team.map((t) => {
                  const scores = latest(t.jobRole);
                  return (
                    <li key={`${t.employeeId}${t.jobRole}`} className="flex justify-between gap-3 py-2">
                      <span>{t.employee.firstName} {t.employee.lastName} <span className="text-neutral-500">· {JOB_LABEL[t.jobRole as JobRole] ?? t.jobRole}</span></span>
                      <span className="shrink-0 font-semibold">{scores.length ? `${Math.round(scores.reduce((s, n) => s + n, 0) / scores.length)}%` : "—"}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-3 text-xs text-neutral-500">These percentages feed each person&apos;s productivity score in appraisals.</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Client&apos;s weekly ratings</CardTitle></CardHeader>
        <CardContent>
          {ratings.length === 0 ? <p className="text-sm text-neutral-500">No ratings yet. Clients rate each week from their portal or review link.</p> : (
            <ul className="divide-y text-sm">
              {ratings.map((r) => (
                <li key={r.id} className="space-y-1 py-2">
                  <p className="font-medium">{RATING_FACES[r.overall - 1]} {r.overall}/5 <span className="font-normal text-neutral-500">· week of {formatDate(r.weekStart)} · {r.byName}</span></p>
                  <p className="text-xs text-neutral-500">{RATING_FIELDS.filter((f) => r[f.key]).map((f) => `${f.label} ${r[f.key]}/5`).join(" · ")}</p>
                  {r.comment && <p className="break-words">{r.comment}</p>}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
