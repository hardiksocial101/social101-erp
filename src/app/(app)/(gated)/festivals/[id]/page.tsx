import Link from "next/link";
import { notFound } from "next/navigation";
import { dayToIdea, removeDay } from "@/app/actions/days";
import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DayForm } from "@/components/workplace/day-form";
import { PlanDaysForm } from "@/components/workplace/plan-days-form";
import { requireModule } from "@/lib/access";
import { formatDate } from "@/lib/date";
import { KIND_NAME, sectorList, sectorsForIndustry } from "@/lib/festivals";
import { workClients } from "@/lib/pickers";
import { canManageClients } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

export default async function DayPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireModule("festivals");
  const day = await prisma.festival.findUnique({ where: { id: (await params).id } });
  if (!day) notFound();
  const mine = await workClients(session);
  const [records, posts] = await Promise.all([
    prisma.client.findMany({ where: { id: { in: mine.map((c) => c.id) } }, select: { id: true, name: true, industry: true }, orderBy: { name: "asc" } }),
    prisma.socialPost.findMany({ where: { scheduledFor: day.date, clientId: { in: mine.map((c) => c.id) } }, include: { client: true }, orderBy: { createdAt: "asc" } }),
  ]);
  const sectors = sectorList(day.sectors);
  const done = new Set(posts.filter((p) => p.title === day.name).map((p) => p.clientId));

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link href={`/festivals?month=${day.date.toISOString().slice(0, 7)}`} className="eyebrow hover:underline">Festivals &amp; days</Link>
        <h1 className="page-title mt-1 break-words">{day.name}</h1>
        <p className="text-sm text-neutral-500">{formatDate(day.date)} · {KIND_NAME[day.kind] ?? day.kind}{day.check && " · confirm this date before scheduling"}</p>
        {day.note && <p className="mt-2 break-words">{day.note}</p>}
      </div>

      <Card>
        <CardHeader><CardTitle>Plan content for clients</CardTitle></CardHeader>
        <CardContent>
          {records.length === 0 ? <p className="text-sm text-neutral-500">You aren&apos;t on any client yet.</p> : (
            <PlanDaysForm submit="Add draft posts">
              <input type="hidden" name="dayId" value={day.id} />
              <fieldset className="grid gap-1 sm:grid-cols-2">
                <legend className="sr-only">Clients</legend>
                {records.map((c) => {
                  const fits = sectorsForIndustry(c.industry).some((s) => sectors.includes(s));
                  return (
                    <label key={c.id} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" name="clientId" value={c.id} defaultChecked={fits && !done.has(c.id)} disabled={done.has(c.id)} className="size-4 accent-[#c4531a]" />
                      <span>{c.name}{done.has(c.id) ? <span className="text-neutral-500"> · already planned</span> : fits && <span className="text-primary"> · suits their industry</span>}</span>
                    </label>
                  );
                })}
              </fieldset>
            </PlanDaysForm>
          )}
        </CardContent>
      </Card>

      {posts.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Posts on this date</CardTitle></CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {posts.map((p) => <li key={p.id} className="py-2"><Link href={`/content/${p.id}`} className="font-medium text-primary hover:underline">{p.title}</Link> <span className="text-neutral-500">· {p.client.name}</span></li>)}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>Not ready to schedule?</CardTitle></CardHeader>
        <CardContent>
          <form action={dayToIdea.bind(null, day.id)} className="flex flex-wrap gap-2">
            <select name="clientId" aria-label="Whose ideaboard" className={cn(selectClass, "w-64")}>
              <option value="">Social101 (company)</option>
              {records.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <Button type="submit" variant="outline">Save to the ideaboard</Button>
          </form>
        </CardContent>
      </Card>

      <details>
        <summary className="cursor-pointer text-sm font-semibold text-primary">Correct this day</summary>
        <Card className="mt-3">
          <CardContent className="space-y-3">
            <DayForm key={`${day.name}${day.date.getTime()}${day.check}`} dayId={day.id} values={{ name: day.name, date: day.date.toISOString().slice(0, 10), kind: day.kind, note: day.note ?? "", sectors, check: day.check }} />
            {canManageClients(session.role) && <form action={removeDay.bind(null, day.id)}><Button type="submit" size="sm" variant="ghost">Remove from the list</Button></form>}
          </CardContent>
        </Card>
      </details>
    </div>
  );
}
