import Link from "next/link";
import { restoreStandardDays } from "@/app/actions/days";
import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DayForm } from "@/components/workplace/day-form";
import { DayRow } from "@/components/workplace/day-row";
import { PlanDaysForm } from "@/components/workplace/plan-days-form";
import { requireModule } from "@/lib/access";
import { monthKey, monthRange, shiftMonth } from "@/lib/content";
import { dateOnly } from "@/lib/date";
import { filteredDays, type DayFilter } from "@/lib/days";
import { KINDS, SECTOR_LABEL, SECTORS } from "@/lib/festivals";
import { workClients } from "@/lib/pickers";
import { canManageClients } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

const monthName = (key: string) => monthRange(key).start.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

export default async function FestivalsPage({ searchParams }: { searchParams: Promise<DayFilter> }) {
  const session = await requireModule("festivals");
  const filter = await searchParams;
  const { days, client, industry, narrow } = await filteredDays(filter, session);
  const clients = await workClients(session);
  const plan = client && clients.some((c) => c.id === client.id) ? client : null;
  const posts = plan ? await prisma.socialPost.findMany({ where: { clientId: plan.id, scheduledFor: { in: days.map((d) => d.date) } }, select: { title: true, scheduledFor: true } }) : [];
  const planned = new Set(posts.map((p) => `${p.scheduledFor.getTime()}|${p.title}`));
  const months = [...new Set(days.map((d) => monthKey(d.date)))];
  const thisMonth = monthKey(dateOnly());
  const options = Array.from({ length: 13 }, (_, i) => shiftMonth(thisMonth, i));
  const manager = canManageClients(session.role);
  const download = new URLSearchParams(Object.entries(filter).filter((e): e is [string, string] => Boolean(e[1])));

  const list = months.map((m) => (
    <Card key={m}>
      <CardHeader><CardTitle>{monthName(m)}</CardTitle></CardHeader>
      <CardContent>
        <ul className="divide-y">
          {days.filter((d) => monthKey(d.date) === m).map((d) => <DayRow key={d.id} day={d} select={Boolean(plan)} planned={planned.has(`${d.date.getTime()}|${d.name}`)} />)}
        </ul>
      </CardContent>
    </Card>
  ));

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Festivals &amp; days</h1>
          <p className="text-sm text-neutral-500">Topical content ideas for clients, December 2026 to December 2027.</p>
        </div>
        <Button variant="outline" nativeButton={false} render={<a href={`/api/days?${download}`}>Download this list</a>} />
      </div>

      <form key={download.toString()} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <select name="month" aria-label="Period" defaultValue={filter.month ?? ""} className={selectClass}>
          <option value="">Next 60 days</option>
          {options.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
        </select>
        <select name="client" aria-label="Client" defaultValue={filter.client ?? ""} className={selectClass}>
          <option value="">Any client</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <select name="sector" aria-label="Industry" defaultValue={filter.sector ?? ""} className={selectClass}>
          <option value="">Any industry</option>
          {SECTORS.filter(([k]) => k !== "ALL").map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <select name="kind" aria-label="Type" defaultValue={filter.kind ?? ""} className={selectClass}>
          <option value="">All types</option>
          {KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <Input name="q" aria-label="Search" placeholder="Search, e.g. Diwali or water" defaultValue={filter.q ?? ""} className="sm:col-span-2 lg:col-span-3" />
        <Button type="submit">Show</Button>
      </form>

      {client && (
        <p className={cn("text-sm text-neutral-600")}>
          {narrow.length ? `Showing days for every brand plus ${narrow.map((s) => SECTOR_LABEL[s]).join(", ")}. ` : industry.length ? "Showing every day. " : `${client.name} has no industry we recognise, so every day is shown. Pick an industry above to narrow it. `}
          {industry.length > 0 && !filter.sector && (
            <Link className="font-semibold text-primary hover:underline" href={`/festivals?${new URLSearchParams({ ...Object.fromEntries(download), all: filter.all ? "" : "1" })}`}>{filter.all ? "Only what suits them" : "Show everything"}</Link>
          )}
        </p>
      )}
      {!client && days.length > 0 && <p className="text-sm text-neutral-500">Choose a client to tick several days and add them to their calendar together.</p>}
      {days.length === 0 && <p className="text-sm text-neutral-500">No days match.</p>}

      {plan ? <PlanDaysForm key={plan.id} submit={`Add ticked days for ${plan.name}`}><input type="hidden" name="clientId" value={plan.id} />{list}</PlanDaysForm> : <div className="space-y-4">{list}</div>}

      <Card>
        <CardHeader><CardTitle>Add a day</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-neutral-500">Client anniversaries, store launches, local events or anything missing.</p>
          <DayForm dayId={null} values={{ name: "", date: "", kind: "OBSERVANCE", note: "", sectors: [], check: false }} />
          {manager && <form action={restoreStandardDays}><Button type="submit" size="sm" variant="ghost">Restore any removed standard days</Button></form>}
        </CardContent>
      </Card>
    </div>
  );
}
