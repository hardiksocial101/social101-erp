import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { saveSpend } from "@/app/actions/crm";
import { ActionForm } from "@/components/agency/action-form";
import { ProgressBar } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { isMonthKey, monthKey, monthRange, shiftMonth } from "@/lib/content";
import { seesAllLeads } from "@/lib/crm";
import { SOURCE_LABEL, SOURCES, STAGE_LABEL, STAGES } from "@/lib/crm-shared";
import { verifySession } from "@/lib/dal";
import { dateOnly } from "@/lib/date";
import { rupees } from "@/lib/payroll";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

const IST = 5.5 * 3600_000;

export default async function SalesReportPage({ searchParams }: { searchParams: Promise<{ month?: string; span?: string }> }) {
  const session = await verifySession();
  if (!(await seesAllLeads(session))) redirect("/crm");
  const s = await searchParams;
  const current = monthKey(dateOnly());
  const month = isMonthKey(s.month) ? s.month : current;
  const span = s.span === "3" ? 3 : 1;
  const first = shiftMonth(month, 1 - span);
  const start = monthRange(first).start;
  const end = monthRange(month).end;
  const months = Array.from({ length: span }, (_, i) => shiftMonth(first, i));

  const [leads, spend] = await Promise.all([
    prisma.lead.findMany({ where: { duplicateOfId: null, isTest: false, createdAt: { gte: new Date(start.getTime() - IST), lt: new Date(end.getTime() - IST) } }, select: { source: true, stage: true, value: true, campaign: true, utmCampaign: true, createdAt: true, firstContactedAt: true, lostReason: true } }),
    prisma.marketingSpend.findMany({ where: { month: { in: months } } }),
  ]);
  const won = leads.filter((l) => l.stage === "WON");
  const sum = (list: { value: number | null }[]) => list.reduce((t, l) => t + (l.value ?? 0), 0);
  const waits = leads.filter((l) => l.firstContactedAt).map((l) => (l.firstContactedAt!.getTime() - l.createdAt.getTime()) / 3600_000);
  const wait = waits.length ? waits.reduce((a, b) => a + b, 0) / waits.length : null;
  const spent = spend.reduce((t, x) => t + x.amount, 0);
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
  const tiles = [
    ["Leads received", String(leads.length)],
    ["Won", `${won.length} · ${pct(won.length, leads.length)}`],
    ["Value won", rupees(sum(won))],
    ["Time to first contact", wait === null ? "—" : wait < 1 ? `${Math.round(wait * 60)} min` : wait < 48 ? `${Math.round(wait)} hours` : `${Math.round(wait / 24)} days`],
  ];
  const bySource = SOURCES.map((source) => {
    const list = leads.filter((l) => l.source === source);
    const wins = list.filter((l) => l.stage === "WON");
    return { source, count: list.length, advanced: list.filter((l) => ["MEETING", "PROPOSAL", "NEGOTIATION", "WON"].includes(l.stage)).length, wins: wins.length, value: sum(wins), cost: spend.filter((x) => x.source === source).reduce((t, x) => t + x.amount, 0) };
  }).filter((r) => r.count || r.cost);
  const campaigns = new Map<string, { count: number; wins: number; value: number }>();
  for (const l of leads) {
    const name = l.campaign ?? l.utmCampaign;
    if (!name) continue;
    const row = campaigns.get(name) ?? { count: 0, wins: 0, value: 0 };
    row.count++;
    if (l.stage === "WON") {
      row.wins++;
      row.value += l.value ?? 0;
    }
    campaigns.set(name, row);
  }
  const lost = new Map<string, number>();
  for (const l of leads) if (l.stage === "LOST" && l.lostReason) lost.set(l.lostReason, (lost.get(l.lostReason) ?? 0) + 1);

  const arrow = "grid size-9 place-items-center rounded-full border border-input bg-card hover:bg-accent";
  const name = (m: string) => monthRange(m).start.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
  const th = "py-2 pr-3 font-medium";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Sales reports</h1>
          <p className="text-sm text-neutral-500">Leads received in the period, and where they are now.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link href={`/crm/reports?month=${shiftMonth(month, -1)}&span=${span}`} aria-label="Earlier" className={arrow}><ChevronLeft className="size-4" /></Link>
          <span className="font-semibold">{span === 1 ? name(month) : `${name(first)} – ${name(month)}`}</span>
          {month < current && <Link href={`/crm/reports?month=${shiftMonth(month, 1)}&span=${span}`} aria-label="Later" className={arrow}><ChevronRight className="size-4" /></Link>}
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/crm/reports?month=${month}&span=${span === 1 ? 3 : 1}`}>{span === 1 ? "Show 3 months" : "Show 1 month"}</Link>} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(([label, value]) => <Card key={label}><CardContent><p className="text-xs font-semibold text-neutral-500 uppercase">{label}</p><p className="mt-1 text-xl font-semibold">{value}</p></CardContent></Card>)}
      </div>

      <Card>
        <CardHeader><CardTitle>Where they are</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {STAGES.map((stage) => {
            const n = leads.filter((l) => l.stage === stage).length;
            return <div key={stage} className="space-y-1 text-sm"><div className="flex justify-between"><span>{STAGE_LABEL[stage]}</span><span className="font-semibold">{n}</span></div><ProgressBar done={n} total={Math.max(leads.length, 1)} /></div>;
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>By source, against what was spent</CardTitle></CardHeader>
        <CardContent className="relative overflow-x-auto">
          {bySource.length === 0 ? <p className="text-sm text-neutral-500">No leads or spend in this period.</p> : (
            <table className="w-full min-w-[44rem] text-sm">
              <thead><tr className="text-left text-xs text-neutral-500"><th className={th}>Source</th><th className={th}>Leads</th><th className={th}>Reached a meeting</th><th className={th}>Won</th><th className={th}>Value won</th><th className={th}>Spent</th><th className={th}>Cost per lead</th><th className={th}>Cost per win</th></tr></thead>
              <tbody className="divide-y">
                {bySource.map((r) => (
                  <tr key={r.source}><td className="py-2 pr-3 font-medium">{SOURCE_LABEL[r.source]}</td><td>{r.count}</td><td>{pct(r.advanced, r.count)}</td><td>{r.wins}</td><td>{rupees(r.value)}</td><td>{r.cost ? rupees(r.cost) : "—"}</td><td>{r.cost && r.count ? rupees(r.cost / r.count) : "—"}</td><td>{r.cost && r.wins ? rupees(r.cost / r.wins) : "—"}</td></tr>
                ))}
                {spent > 0 && <tr className="font-semibold"><td className="py-2 pr-3">All</td><td>{leads.length}</td><td /><td>{won.length}</td><td>{rupees(sum(won))}</td><td>{rupees(spent)}</td><td>{leads.length ? rupees(spent / leads.length) : "—"}</td><td>{won.length ? rupees(spent / won.length) : "—"}</td></tr>}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>By campaign</CardTitle></CardHeader>
          <CardContent>
            {campaigns.size === 0 ? <p className="text-sm text-neutral-500">No campaign names recorded yet.</p> : (
              <ul className="divide-y text-sm">{[...campaigns].sort((a, b) => b[1].count - a[1].count).slice(0, 20).map(([campaign, r]) => <li key={campaign} className="flex justify-between gap-3 py-2"><span className="min-w-0 break-words">{campaign}</span><span className="shrink-0 text-neutral-500">{r.count} {r.count === 1 ? "lead" : "leads"} · {r.wins} won{r.value ? ` · ${rupees(r.value)}` : ""}</span></li>)}</ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Why leads were lost</CardTitle></CardHeader>
          <CardContent>
            {lost.size === 0 ? <p className="text-sm text-neutral-500">Nothing lost in this period.</p> : (
              <ul className="divide-y text-sm">{[...lost].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([why, n]) => <li key={why} className={cn("flex justify-between gap-3 py-2")}><span className="min-w-0 break-words">{why}</span><span className="text-neutral-500">{n}</span></li>)}</ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="max-w-3xl">
        <CardHeader><CardTitle>Record marketing spend</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <ActionForm action={saveSpend} submit="Save spend" fields={[
            { name: "month", label: "Month (YYYY-MM)", required: true, defaultValue: month },
            { name: "source", label: "Source", type: "select", options: SOURCES.map((x) => [x, SOURCE_LABEL[x]]), defaultValue: "META_AD" },
            { name: "amount", label: "Total spent that month (₹, 0 to remove)", type: "number", required: true, wide: true },
          ]} />
          <p className="text-xs text-neutral-500">Spend is typed in here from your ad accounts; it isn&apos;t pulled automatically.</p>
        </CardContent>
      </Card>
    </div>
  );
}
