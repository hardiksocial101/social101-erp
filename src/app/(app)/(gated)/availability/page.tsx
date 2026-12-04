import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { leaveBetween, shortRange } from "@/lib/availability";
import { isMonthKey, monthKey, monthRange, shiftMonth } from "@/lib/content";
import { dateOnly, formatDate } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";
import { isWorkday } from "@/lib/week";

export default async function AvailabilityPage({ searchParams }: { searchParams: Promise<{ month?: string; team?: string }> }) {
  const session = await requireModule("availability");
  const params = await searchParams;
  const today = dateOnly();
  const month = isMonthKey(params.month) ? params.month : monthKey(today);
  const { start, end } = monthRange(month);
  const last = new Date(end.getTime() - 86_400_000);
  const mine = params.team === "mine";

  // "My team" is anyone sharing a client or project, plus my manager and reports.
  const me = session.employeeId;
  const teamFilter = {
    OR: [
      { id: me },
      { allocations: { some: { client: { OR: [{ allocations: { some: { employeeId: me } } }, { teamLeaderId: me }, { accountManagerId: me }] } } } },
      { ledClients: { some: { allocations: { some: { employeeId: me } } } } },
      { projectMemberships: { some: { project: { members: { some: { employeeId: me } } } } } },
      { managerId: me },
      { directReports: { some: { id: me } } },
    ],
  };
  const people = await prisma.employee.findMany({ where: { status: { not: "EXITED" }, ...(mine && teamFilter) }, orderBy: { firstName: "asc" } });
  const ids = people.map((p) => p.id);
  const [leave, holidays, soon] = await Promise.all([
    leaveBetween(start, last, { employeeIds: ids, withPending: true }),
    prisma.holiday.findMany({ where: { date: { gte: start, lt: end }, isOptional: false } }),
    leaveBetween(today, new Date(today.getTime() + 60 * 86_400_000), { employeeIds: ids, withPending: true }),
  ]);
  const days = Array.from({ length: last.getUTCDate() }, (_, i) => new Date(start.getTime() + i * 86_400_000));
  const holiday = new Map(holidays.map((h) => [h.date.getTime(), h.name]));
  const nowAway = soon.filter((l) => l.status === "APPROVED" && l.startDate <= today);
  const coming = soon.filter((l) => !(l.status === "APPROVED" && l.startDate <= today));

  const href = (m: string, team = params.team) => `/availability?month=${m}${team === "mine" ? "&team=mine" : ""}`;
  const arrow = "grid size-9 place-items-center rounded-full border border-input bg-card hover:bg-accent";
  const name = (l: { employee: { firstName: string; lastName: string } }) => `${l.employee.firstName} ${l.employee.lastName}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Who&apos;s away</h1>
          <p className="text-sm text-neutral-500">Check this before you set deadlines, shoots or meetings.</p>
        </div>
        <div className="flex gap-2">
          <Button variant={mine ? "outline" : "default"} size="sm" nativeButton={false} render={<Link href={href(month, "")}>Everyone</Link>} />
          <Button variant={mine ? "default" : "outline"} size="sm" nativeButton={false} render={<Link href={href(month, "mine")}>My team</Link>} />
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/leave">Request leave</Link>} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Away today</CardTitle></CardHeader>
          <CardContent>
            {nowAway.length === 0 ? <p className="text-sm text-neutral-500">Nobody is on leave today.</p> : (
              <ul className="space-y-1 text-sm">{nowAway.map((l) => <li key={l.id} className="flex justify-between gap-3"><span className="font-medium">{name(l)}</span><span className="text-neutral-500">back after {formatDate(l.endDate)}</span></li>)}</ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Coming up</CardTitle></CardHeader>
          <CardContent>
            {coming.length === 0 ? <p className="text-sm text-neutral-500">No leave booked in the next two months.</p> : (
              <ul className="max-h-56 space-y-1 overflow-y-auto text-sm">
                {coming.map((l) => <li key={l.id} className="flex justify-between gap-3"><span className="font-medium">{name(l)}</span><span className="shrink-0 text-neutral-500">{shortRange(l.startDate, l.endDate)}{l.status === "PENDING" && " · not yet approved"}</span></li>)}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center gap-3">
        <Link href={href(shiftMonth(month, -1))} aria-label="Previous month" className={arrow}><ChevronLeft className="size-4" /></Link>
        <span className="font-semibold">{start.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}</span>
        <Link href={href(shiftMonth(month, 1))} aria-label="Next month" className={arrow}><ChevronRight className="size-4" /></Link>
      </div>

      <Card>
        <CardContent className="space-y-3">
          {/* Positioned, so the hidden screen-reader labels scroll with the table instead of widening the page. */}
          <div className="relative overflow-x-auto">
            <table className="w-full border-separate border-spacing-0.5 text-xs">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-card pr-2 text-left font-medium text-neutral-500">Person</th>
                  {days.map((d) => (
                    <th key={d.getTime()} className={cn("min-w-6 font-medium", d.getTime() === today.getTime() ? "text-primary" : "text-neutral-500")}>
                      <span className="block text-[0.6rem] uppercase">{d.toLocaleDateString("en-IN", { weekday: "narrow", timeZone: "UTC" })}</span>
                      {d.getUTCDate()}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.id}>
                    <th scope="row" className="sticky left-0 z-10 max-w-36 truncate bg-card pr-2 text-left font-medium">{p.firstName} {p.lastName}</th>
                    {days.map((d) => {
                      const l = leave.find((x) => x.employeeId === p.id && x.startDate <= d && x.endDate >= d);
                      const off = !isWorkday(d) || holiday.has(d.getTime());
                      const what = l ? (l.status === "APPROVED" ? "On leave" : "Leave requested") : holiday.get(d.getTime()) ?? (off ? "Weekly off" : "");
                      return (
                        <td key={d.getTime()} title={what ? `${p.firstName}, ${formatDate(d)}: ${what}` : undefined}
                          className={cn("h-6 rounded", l && !off ? (l.status === "APPROVED" ? "bg-primary" : "border border-dashed border-primary bg-accent") : off ? "bg-neutral-200" : "bg-muted")}>
                          {what && <span className="sr-only">{what}</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="flex flex-wrap gap-4 text-xs text-neutral-500">
            <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-primary" /> On leave</span>
            <span className="flex items-center gap-1.5"><span className="size-3 rounded border border-dashed border-primary bg-accent" /> Requested</span>
            <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-neutral-200" /> Sunday or holiday</span>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
