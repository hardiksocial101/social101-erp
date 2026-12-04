import Link from "next/link";
import { selectClass } from "@/components/agency/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { leadScope, seesAllLeads } from "@/lib/crm";
import { OPEN_STAGES, SOURCE_LABEL, SOURCES, STAGE_LABEL } from "@/lib/crm-shared";
import { verifySession } from "@/lib/dal";
import { dateOnly, formatDate, formatDateTime } from "@/lib/date";
import { rupees } from "@/lib/payroll";
import { peopleOptions } from "@/lib/pickers";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

type Search = { view?: string; q?: string; source?: string; owner?: string };
const VIEWS = [["", "Pipeline"], ["won", "Won"], ["lost", "Lost"], ["all", "Everything"]] as const;

export default async function CrmPage({ searchParams }: { searchParams: Promise<Search> }) {
  const session = await verifySession();
  const s = await searchParams;
  const all = await seesAllLeads(session);
  const scope = await leadScope(session);
  const view = VIEWS.some(([v]) => v === s.view) ? (s.view ?? "") : "";
  const q = (s.q ?? "").trim().slice(0, 80);
  const where = {
    ...scope,
    ...(view === "" && { stage: { in: OPEN_STAGES } }),
    ...(view === "won" && { stage: "WON" }),
    ...(view === "lost" && { stage: "LOST" }),
    ...(s.source && SOURCE_LABEL[s.source] && { source: s.source }),
    ...(s.owner && all && { ownerId: s.owner === "none" ? null : s.owner }),
    ...(q && { OR: [{ name: { contains: q } }, { company: { contains: q } }, { phone: { contains: q } }, { email: { contains: q.toLowerCase() } }, { campaign: { contains: q } }] }),
  };
  const now = new Date();
  const monthStart = new Date(Date.UTC(dateOnly().getUTCFullYear(), dateOnly().getUTCMonth(), 1) - 5.5 * 3600_000);
  const [leads, fresh, due, pipeline, won, people] = await Promise.all([
    prisma.lead.findMany({ where, include: { owner: true }, orderBy: view === "" ? [{ createdAt: "desc" }] : [{ lastActivityAt: "desc" }], take: 300 }),
    prisma.lead.count({ where: { ...scope, stage: "NEW", isTest: false } }),
    prisma.lead.count({ where: { ...scope, stage: { in: OPEN_STAGES }, nextFollowUpAt: { lte: now } } }),
    prisma.lead.aggregate({ where: { ...scope, stage: { in: OPEN_STAGES }, isTest: false }, _sum: { value: true }, _count: true }),
    prisma.lead.aggregate({ where: { ...scope, stage: "WON", isTest: false, wonAt: { gte: monthStart } }, _sum: { value: true }, _count: true }),
    all ? peopleOptions() : [],
  ]);
  const tiles = [
    ["Not yet contacted", String(fresh)],
    ["Follow-ups due", String(due)],
    ["In the pipeline", `${pipeline._count} · ${rupees(pipeline._sum.value ?? 0)}`],
    ["Won this month", `${won._count} · ${rupees(won._sum.value ?? 0)}`],
  ];
  const href = (v: string) => {
    const p = new URLSearchParams(Object.entries({ view: v, q, source: s.source ?? "", owner: s.owner ?? "" }).filter(([, x]) => x));
    return `/crm${p.size ? `?${p}` : ""}`;
  };

  const card = (l: (typeof leads)[number]) => {
    const late = l.nextFollowUpAt && l.nextFollowUpAt <= now && OPEN_STAGES.includes(l.stage);
    return (
      <Link key={l.id} href={`/crm/${l.id}`} className="block space-y-1 rounded-2xl border bg-card p-3 text-sm transition-colors hover:bg-accent">
        <p className="font-semibold break-words">{l.name}</p>
        {l.company && <p className="text-neutral-600 break-words">{l.company}</p>}
        <p className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">{SOURCE_LABEL[l.source] ?? l.source}</Badge>
          {l.isTest && <Badge variant="secondary">Test</Badge>}
          {l.value ? <span className="text-xs font-semibold">{rupees(l.value)}</span> : null}
        </p>
        <p className="text-xs text-neutral-500">{l.owner ? l.owner.firstName : "Unassigned"} · {view === "" ? formatDate(l.createdAt) : STAGE_LABEL[l.stage]}</p>
        {l.nextFollowUpAt && OPEN_STAGES.includes(l.stage) && <p className={cn("text-xs", late ? "font-semibold text-destructive" : "text-neutral-500")}>Follow up {formatDateTime(l.nextFollowUpAt)}</p>}
      </Link>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Leads</h1>
          <p className="text-sm text-neutral-500">{all ? "Everyone who might work with Social101." : "Leads given to you. You can also pass new ones to sales."}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {session.role === "ADMIN" && <Button variant="outline" nativeButton={false} render={<Link href="/crm/connect">Website &amp; ads</Link>} />}
          <Button nativeButton={false} render={<Link href="/crm/new">Add a lead</Link>} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(([label, value]) => <Card key={label}><CardContent><p className="text-xs font-semibold text-neutral-500 uppercase">{label}</p><p className="mt-1 text-lg font-semibold">{value}</p></CardContent></Card>)}
      </div>
      <nav className="flex flex-wrap gap-2">
        {VIEWS.map(([v, label]) => <Link key={label} href={href(v)} aria-current={view === v ? "page" : undefined} className={cn("rounded-full border px-3.5 py-1.5 text-xs font-medium", view === v ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-accent")}>{label}</Link>)}
      </nav>
      <form key={href(view)} className="flex flex-wrap gap-2">
        <input type="hidden" name="view" value={view} />
        <Input name="q" defaultValue={q} placeholder="Name, company, phone, campaign" aria-label="Search" className="w-full sm:w-72" />
        <select name="source" defaultValue={s.source ?? ""} aria-label="Source" className={cn(selectClass, "w-40")}><option value="">All sources</option>{SOURCES.map((x) => <option key={x} value={x}>{SOURCE_LABEL[x]}</option>)}</select>
        {all && <select name="owner" defaultValue={s.owner ?? ""} aria-label="Owner" className={cn(selectClass, "w-52")}><option value="">Anyone</option><option value="none">Unassigned</option>{people.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>}
        <Button type="submit" variant="outline">Filter</Button>
      </form>
      {leads.length === 0 && <p className="text-sm text-neutral-500">No leads here.</p>}
      {view === "" && leads.length > 0 ? (
        <div className="relative -mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
          {OPEN_STAGES.map((stage) => {
            const list = leads.filter((l) => l.stage === stage);
            return (
              <section key={stage} className="w-64 shrink-0 snap-start space-y-2 rounded-2xl bg-muted p-2">
                <h2 className="flex justify-between px-1 text-xs font-semibold uppercase">{STAGE_LABEL[stage]}<span className="text-neutral-500">{list.length}</span></h2>
                {list.map(card)}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{leads.map(card)}</div>
      )}
    </div>
  );
}
