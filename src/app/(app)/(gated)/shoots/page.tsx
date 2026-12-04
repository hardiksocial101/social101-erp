import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { shootScope } from "@/lib/client-scope";
import { requireModule } from "@/lib/access";
import { canHandleShootCosts, canRunProduction } from "@/lib/client-access";
import { SHOOT_STATUS } from "@/lib/agency";
import { dateOnly, formatDate } from "@/lib/date";
import { rupees } from "@/lib/payroll";
import { prisma } from "@/lib/prisma";

export default async function ShootsPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const session = await requireModule("shoots");
  const { client } = await searchParams;
  const money = await canHandleShootCosts(session);
  const runs = await canRunProduction(session);
  const where = { ...(client && { clientId: client }), AND: [shootScope(session, runs)] };
  const include = { client: { select: { name: true } }, crew: { include: { employee: true } }, costs: money } as const;
  const today = dateOnly();
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));

  const [waiting, upcoming, past] = await Promise.all([
    prisma.shoot.findMany({ where: { ...where, status: "REQUESTED" }, include, orderBy: { createdAt: "asc" } }),
    prisma.shoot.findMany({ where: { ...where, status: "SCHEDULED" }, include, orderBy: [{ date: "asc" }, { startTime: "asc" }] }),
    prisma.shoot.findMany({ where: { ...where, status: "COMPLETED" }, include, orderBy: { date: "desc" }, take: 20 }),
  ]);
  const monthCost = [...upcoming, ...past]
    .filter((s) => s.date && s.date >= monthStart && s.date.getUTCMonth() === today.getUTCMonth())
    .reduce((sum, s) => sum + (s.costs ?? []).reduce((t, c) => t + c.amount, 0), 0);

  const section = (title: string, rows: typeof waiting, empty: string) => (
    <Card>
      <CardHeader><CardTitle>{title} ({rows.length})</CardTitle></CardHeader>
      <CardContent>
        {rows.length === 0 && <p className="text-sm text-neutral-500">{empty}</p>}
        <ul className="divide-y">
          {rows.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <div className="min-w-0">
                <Link href={`/shoots/${s.id}`} className="font-semibold hover:underline">{s.title}</Link>
                <p className="text-xs text-neutral-500">
                  {s.client.name}
                  {s.date ? ` · ${formatDate(s.date)}${s.startTime ? ` ${s.startTime}` : ""}` : s.preferredDate ? ` · prefers ${formatDate(s.preferredDate)}` : ""}
                  {s.crew.length > 0 && ` · ${s.crew.map((c) => c.employee.firstName).join(", ")}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {money && s.costs.length > 0 && <span className="tabular-nums">{rupees(s.costs.reduce((t, c) => t + c.amount, 0))}</span>}
                <Badge variant={s.status === "REQUESTED" ? "destructive" : "default"}>{SHOOT_STATUS[s.status]}</Badge>
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Shoots</h1>
          <p className="text-sm text-neutral-500">{money ? `Costs this month: ${rupees(monthCost)}` : "Request a shoot and see when it's booked."}</p>
        </div>
        <Button nativeButton={false} render={<Link href={`/shoots/new${client ? `?client=${client}` : ""}`}>Request a shoot</Link>} />
      </div>
      {section("Awaiting a date", waiting, "No open requests.")}
      {section("Scheduled", upcoming, "Nothing booked.")}
      {section("Completed", past, "None yet.")}
    </div>
  );
}
