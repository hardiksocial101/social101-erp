import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { KpiBoard } from "@/components/agency/kpi-board";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { companyMetrics, formatMetric } from "@/lib/company-metrics";
import { isMonthKey, monthKey, monthRange, shiftMonth } from "@/lib/content";
import { canUseLeads } from "@/lib/crm";
import { dateOnly } from "@/lib/date";
import { deliverableProgress } from "@/lib/deliverables";
import { isFinance } from "@/lib/finance";
import { achievement, periodLabel } from "@/lib/kpis";
import { canManageClients } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export default async function KpisPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const session = await requireModule("kpis");
  const manager = canManageClients(session.role);
  const money = isFinance(session);
  const leads = canUseLeads(session);
  const current = monthKey(dateOnly());
  const asked = (await searchParams).month;
  const month = isMonthKey(asked) && asked <= current ? asked : current;
  const { start, end } = monthRange(month);

  const [metrics, before, own, clients, deliverables] = await Promise.all([
    companyMetrics(month, money, leads),
    companyMetrics(shiftMonth(month, -1), money, leads),
    prisma.kpi.findMany({ where: { clientId: null }, include: { values: { orderBy: { periodStart: "desc" }, take: 6 } }, orderBy: { name: "asc" } }),
    prisma.client.findMany({
      where: { status: "ACTIVE", ...(!manager && { OR: [{ teamLeaderId: session.employeeId }, { accountManagerId: session.employeeId }, { allocations: { some: { employeeId: session.employeeId } } }] }) },
      include: {
        kpis: { include: { values: { where: { periodStart: { gte: start, lt: end } }, orderBy: { periodStart: "desc" } } } },
        ratings: { where: { weekStart: { gte: start, lt: end } } },
      },
      orderBy: { name: "asc" },
    }),
    deliverableProgress(month),
  ]);

  const arrow = "grid size-9 place-items-center rounded-full border border-input bg-card hover:bg-accent";
  const mean = (list: number[]) => (list.length ? list.reduce((s, n) => s + n, 0) / list.length : null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">KPIs</h1>
          <p className="text-sm text-neutral-500">How Social101 and each client are doing</p>
        </div>
        <div className="flex items-center gap-3">
          <Link href={`/kpis?month=${shiftMonth(month, -1)}`} aria-label="Previous month" className={arrow}><ChevronLeft className="size-4" /></Link>
          <span className="font-semibold">{periodLabel("MONTHLY", start)}</span>
          {month < current && <Link href={`/kpis?month=${shiftMonth(month, 1)}`} aria-label="Next month" className={arrow}><ChevronRight className="size-4" /></Link>}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((m) => {
          const previous = before.find((b) => b.label === m.label);
          return (
            <Card key={m.label}>
              <CardContent>
                <p className="text-xs font-semibold text-neutral-500 uppercase">{m.label}</p>
                <p className="mt-1 text-2xl font-semibold">{formatMetric(m)}</p>
                <p className="text-xs text-neutral-500">{m.hint}</p>
                {previous && <p className="mt-1 text-xs text-neutral-400">Month before: {formatMetric(previous)}</p>}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader><CardTitle>{manager ? "Clients" : "Your clients"}</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          {clients.length === 0 ? <p className="text-sm text-neutral-500">No active clients to show.</p> : (
            <table className="w-full min-w-[32rem] text-sm">
              <thead><tr className="text-left text-xs text-neutral-500"><th className="py-2 font-medium">Client</th><th className="font-medium">KPIs against target</th><th className="font-medium">Delivery</th><th className="font-medium">Their rating</th></tr></thead>
              <tbody className="divide-y">
                {clients.map((c) => {
                  const kpi = mean(c.kpis.filter((k) => k.values[0]).map((k) => achievement(k.values[0].value, k.target, k.lowerIsBetter)));
                  const rows = deliverables.filter((d) => d.clientId === c.id);
                  const promised = rows.reduce((s, d) => s + d.monthly, 0);
                  const rating = mean(c.ratings.map((r) => r.overall));
                  return (
                    <tr key={c.id}>
                      <td className="py-2"><Link href={`/clients/${c.id}/kpis`} className="font-medium text-primary hover:underline">{c.name}</Link></td>
                      <td>{kpi === null ? "—" : `${Math.round(kpi)}%`}</td>
                      <td>{promised ? `${Math.round((rows.reduce((s, d) => s + Math.min(d.done, d.monthly), 0) / promised) * 100)}%` : "—"}</td>
                      <td>{rating === null ? "—" : `${rating.toFixed(1)} / 5`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Social101&apos;s own targets</h2>
        <KpiBoard clientId={null} kpis={own} canDefine={manager} canRecord={manager} />
      </div>
    </div>
  );
}
