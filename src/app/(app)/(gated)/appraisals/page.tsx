import Link from "next/link";
import { giveThanks } from "@/app/actions/appraisals";
import { ActionForm } from "@/components/agency/action-form";
import { ScoreParts } from "@/components/agency/scorecard";
import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { grade, periodOptions, periodRange, scorecards, THANKS_PER_WEEK, thanksWeekStart, type Part } from "@/lib/appraisal";
import { formatDate } from "@/lib/date";
import { peopleOptions } from "@/lib/pickers";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

export default async function AppraisalsPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const session = await requireModule("appraisals");
  const options = periodOptions();
  const period = periodRange((await searchParams).period ?? "") ?? options[0];
  const reviewer = session.role === "ADMIN" || session.role === "HR";

  const team = reviewer
    ? await prisma.employee.findMany({
        where: { status: { not: "EXITED" }, ...(session.role !== "ADMIN" && { user: { role: { not: "ADMIN" } } }) },
        include: { appraisals: { where: { period: period.key } } },
        orderBy: { firstName: "asc" },
      })
    : [];
  const cards = await scorecards(period.key, [...new Set([session.employeeId, ...team.map((e) => e.id)])]);
  const mine = cards.get(session.employeeId)!;

  const [shared, thanks, people] = await Promise.all([
    prisma.appraisal.findMany({ where: { employeeId: session.employeeId, sharedAt: { not: null } }, orderBy: { sharedAt: "desc" } }),
    prisma.kudos.findMany({ where: { toId: session.employeeId }, include: { from: true }, orderBy: { createdAt: "desc" }, take: 8 }),
    peopleOptions(),
  ]);
  const given = await prisma.kudos.findMany({ where: { fromId: session.employeeId, createdAt: { gte: thanksWeekStart() } }, include: { to: true }, orderBy: { createdAt: "asc" } });
  const left = Math.max(THANKS_PER_WEEK - given.length, 0);
  const thanked = new Set(given.map((k) => k.toId));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Appraisals</h1>
          <p className="text-sm text-neutral-500">Scored from attendance, daily plans, tasks, client KPIs and ratings, thank-yous and ideas</p>
        </div>
        <form className="flex gap-2">
          <select name="period" defaultValue={period.key} aria-label="Period" className={cn(selectClass, "w-56")}>
            {options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
          </select>
          <Button type="submit" variant="outline">View</Button>
        </form>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Your standing · {period.label}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <p><span className="text-4xl font-semibold">{mine.total ?? "—"}</span>{mine.total !== null && <span className="ml-2 text-sm text-neutral-500">out of 100 · {grade(mine.total)}</span>}</p>
            <ScoreParts parts={mine.parts} />
            <p className="text-xs text-neutral-500">This updates as you work. Your final appraisal appears below once HR shares it.</p>
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Thank someone who helped you</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-neutral-500">
                {left > 0 ? `${left} of ${THANKS_PER_WEEK} left this week.` : `You've used both for this week. You get new ones on Monday.`}
                {given.length > 0 && ` Thanked: ${given.map((k) => k.to.firstName).join(", ")}.`}
              </p>
              {left > 0 && (
                <ActionForm action={giveThanks} submit="Send thank-you" resetKey={given.length} fields={[
                  { name: "toId", label: "Colleague", type: "select", options: people.filter((p) => p.id !== session.employeeId && !thanked.has(p.id)).map((p) => [p.id, p.label]), wide: true },
                  { name: "reason", label: "What did they help with?", required: true, wide: true },
                ]} />
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Thanks you&apos;ve received</CardTitle></CardHeader>
            <CardContent>
              {thanks.length === 0 ? <p className="text-sm text-neutral-500">None yet.</p> : (
                <ul className="divide-y text-sm">
                  {thanks.map((k) => <li key={k.id} className="py-2 break-words">{k.reason} <span className="text-xs text-neutral-500">· {k.from.firstName}, {formatDate(k.createdAt)}</span></li>)}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {shared.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold">Shared with you</h2>
          {shared.map((a) => {
            const total = Math.min(Math.max(Math.round(a.total + a.adjustment), 0), 100);
            return (
              <Card key={a.id}>
                <CardContent>
                  <details>
                    <summary className="cursor-pointer text-sm font-semibold">{periodRange(a.period)?.label} · {total}/100 · {grade(total)}</summary>
                    <div className="mt-3 space-y-3">
                      <ScoreParts parts={JSON.parse(a.scores) as Part[]} />
                      {a.adjustment !== 0 && <p className="text-sm">Adjusted by {a.adjustment > 0 ? "+" : ""}{a.adjustment} points.</p>}
                      {a.comments && <p className="text-sm break-words whitespace-pre-wrap">{a.comments}</p>}
                    </div>
                  </details>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {reviewer && (
        <Card>
          <CardHeader><CardTitle>Team · {period.label}</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead><tr className="text-left text-xs text-neutral-500"><th className="py-2 font-medium">Person</th>{mine.parts.map((p) => <th key={p.key} className="font-medium">{p.label}</th>)}<th className="font-medium">Score</th><th className="font-medium">Status</th></tr></thead>
              <tbody className="divide-y">
                {team.map((e) => ({ e, card: cards.get(e.id)! })).sort((a, b) => (b.card.total ?? -1) - (a.card.total ?? -1)).map(({ e, card }) => {
                  const saved = e.appraisals[0];
                  return (
                    <tr key={e.id}>
                      <td className="py-2"><Link href={`/appraisals/${e.id}?period=${period.key}`} className="font-medium text-primary hover:underline">{e.firstName} {e.lastName}</Link></td>
                      {card.parts.map((p) => <td key={p.key}>{p.score ?? "—"}</td>)}
                      <td className="font-semibold">{card.total ?? "—"}</td>
                      <td className="text-xs text-neutral-500">{saved ? (saved.sharedAt ? "Shared" : "Saved") : "Not reviewed"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
