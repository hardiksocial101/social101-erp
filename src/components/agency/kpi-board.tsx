import { addKpi, recordKpi, removeKpi, setKpiTarget } from "@/app/actions/kpis";
import { ActionForm } from "@/components/agency/action-form";
import { ProgressBar, selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { JOB_LABEL, JobRole } from "@/lib/agency";
import { achievement, periodLabel, recentPeriods } from "@/lib/kpis";
import { cn } from "@/lib/utils";

type Kpi = { id: string; name: string; unit: string | null; cadence: string; target: number; lowerIsBetter: boolean; jobRole: string | null; values: { periodStart: Date; value: number }[] };

const amount = (n: number, unit: string | null) => `${n.toLocaleString("en-IN")}${unit ? ` ${unit}` : ""}`;

/** The KPI list for one client, or for the company when clientId is null. */
export function KpiBoard({ clientId, kpis, canDefine, canRecord }: { clientId: string | null; kpis: Kpi[]; canDefine: boolean; canRecord: boolean }) {
  return (
    <div className="space-y-4">
      {kpis.length === 0 && <p className="text-sm text-neutral-500">No KPIs set yet.</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {kpis.map((k) => {
          const periods = recentPeriods(k.cadence, 6);
          const history = periods.map((start) => ({ start, value: k.values.find((v) => v.periodStart.getTime() === start.getTime())?.value }));
          const latest = history.find((h) => h.value !== undefined);
          const pct = latest ? achievement(latest.value!, k.target, k.lowerIsBetter) : null;
          return (
            <Card key={k.id}>
              <CardContent className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold break-words">{k.name}</p>
                    <p className="text-xs text-neutral-500">
                      {k.cadence === "WEEKLY" ? "Weekly" : "Monthly"} · target {k.lowerIsBetter ? "at most " : ""}{amount(k.target, k.unit)}
                      {k.jobRole && ` · ${JOB_LABEL[k.jobRole as JobRole] ?? k.jobRole}`}
                    </p>
                  </div>
                  <p className={cn("shrink-0 text-xl font-semibold", pct === null ? "text-neutral-400" : pct >= 100 ? "text-success" : pct < 70 ? "text-destructive" : "text-primary")}>
                    {pct === null ? "—" : `${pct}%`}
                  </p>
                </div>
                {pct !== null && <ProgressBar done={pct} total={100} />}
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-500">
                  {history.filter((h) => h.value !== undefined).map((h) => (
                    <li key={h.start.getTime()}>{periodLabel(k.cadence, h.start)}: <span className="font-semibold text-neutral-800">{amount(h.value!, k.unit)}</span></li>
                  ))}
                  {!latest && <li>No figures yet.</li>}
                </ul>
                {canRecord && (
                  <form action={recordKpi.bind(null, clientId, k.id)} className="flex flex-wrap gap-2">
                    <select name="period" aria-label="Period" className={cn(selectClass, "w-auto")}>
                      <option value="now">{k.cadence === "WEEKLY" ? "This week" : "This month"}</option>
                      <option value="last">{k.cadence === "WEEKLY" ? "Last week" : "Last month"}</option>
                    </select>
                    <Input name="value" type="number" step="any" min={0} required aria-label={`Figure for ${k.name}`} placeholder="Figure" className="w-28" />
                    <Button type="submit" size="sm">Record</Button>
                  </form>
                )}
                {canDefine && (
                  <details className="text-xs">
                    <summary className="cursor-pointer text-neutral-500">Change target or remove</summary>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <form action={setKpiTarget.bind(null, clientId, k.id)} className="flex gap-2">
                        <Input name="target" type="number" step="any" min={0} required defaultValue={k.target} aria-label="New target" className="w-28" />
                        <Button type="submit" size="sm" variant="outline">Save target</Button>
                      </form>
                      <form action={removeKpi.bind(null, clientId, k.id)}><Button type="submit" size="sm" variant="ghost">Remove KPI</Button></form>
                    </div>
                  </details>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
      {canDefine && (
        <Card>
          <CardHeader><CardTitle>Add a KPI</CardTitle></CardHeader>
          <CardContent>
            <ActionForm action={addKpi.bind(null, clientId)} submit="Add KPI" resetKey={kpis.length} fields={[
              { name: "name", label: "KPI", required: true },
              { name: "unit", label: "Unit (%, ₹, sec…)" },
              { name: "cadence", label: "Tracked", type: "select", options: [["MONTHLY", "Monthly"], ["WEEKLY", "Weekly"]] },
              { name: "target", label: "Target", type: "number", required: true },
              { name: "direction", label: "Better when", type: "select", options: [["higher", "Higher"], ["lower", "Lower"]] },
              { name: "jobRole", label: "Who answers for it", type: "select", options: [["", "Nobody in particular"], ...JobRole.map((r) => [r, JOB_LABEL[r]] as [string, string])] },
            ]} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
