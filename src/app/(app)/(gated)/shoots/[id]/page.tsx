import { FileLink } from "@/components/viewer/file-link";
import Link from "next/link";
import { notFound } from "next/navigation";
import { removeShootCost } from "@/app/actions/shoots";
import { CostForm, FinishShootForm, ScheduleForm } from "@/components/agency/work-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SHOOT_STATUS } from "@/lib/agency";
import { canRunProduction, clientAccess } from "@/lib/client-access";
import { verifySession } from "@/lib/dal";
import { formatDate } from "@/lib/date";
import { rupees } from "@/lib/payroll";
import { peopleOptions } from "@/lib/pickers";
import { prisma } from "@/lib/prisma";

export default async function ShootPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await verifySession();
  const s = await prisma.shoot.findUnique({
    where: { id },
    include: { client: true, requestedBy: true, crew: { include: { employee: true } }, costs: true },
  });
  if (!s) notFound();
  const production = await canRunProduction(session);
  const seesCosts = production || Boolean((await clientAccess(session, s.clientId))?.canReview);
  const total = s.costs.reduce((t, c) => t + c.amount, 0);
  const open = s.status === "REQUESTED" || s.status === "SCHEDULED";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href="/shoots" className="eyebrow hover:underline">Shoots</Link>
          <h1 className="page-title mt-1 break-words">{s.title}</h1>
          <p className="text-sm text-neutral-500">
            <Link href={`/clients/${s.clientId}`} className="hover:underline">{s.client.name}</Link> · requested by {s.requestedBy.firstName} {s.requestedBy.lastName}
          </p>
        </div>
        <Badge variant={s.status === "REQUESTED" ? "destructive" : "default"}>{SHOOT_STATUS[s.status]}</Badge>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Details</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p>{s.date ? `${formatDate(s.date)}${s.startTime ? ` at ${s.startTime}` : ""}` : s.preferredDate ? `Preferred: ${formatDate(s.preferredDate)}` : "No date yet"}</p>
              <p className="text-neutral-500">{s.location || "Location not set"}</p>
              {s.crew.length > 0 && <p>Crew: {s.crew.map((c) => `${c.employee.firstName} ${c.employee.lastName}`).join(", ")}</p>}
              <p className="border-t pt-2 break-words whitespace-pre-wrap">{s.brief || "No brief written."}</p>
              {s.driveUrl && <FileLink href={s.driveUrl} name="Footage" className="block font-semibold text-primary hover:underline">Footage folder</FileLink>}
            </CardContent>
          </Card>
          {seesCosts && (
            <Card>
              <CardHeader><CardTitle>Costs · {rupees(total)}</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <ul className="divide-y text-sm">
                  {s.costs.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-3 py-1.5">
                      <span>{c.label}</span>
                      <span className="flex items-center gap-2 tabular-nums">
                        {rupees(c.amount)}
                        {production && (
                          <form action={removeShootCost.bind(null, s.id, c.id)}><Button type="submit" size="xs" variant="ghost">Remove</Button></form>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
                {s.costs.length === 0 && <p className="text-sm text-neutral-500">No costs recorded.</p>}
                {production && <CostForm shootId={s.id} count={s.costs.length} />}
              </CardContent>
            </Card>
          )}
        </div>
        {production && s.status !== "CANCELLED" && (
          <div className="space-y-6">
            {open && (
              <Card>
                <CardHeader><CardTitle>Schedule and crew</CardTitle></CardHeader>
                <CardContent>
                  <ScheduleForm
                    shootId={s.id}
                    people={await peopleOptions()}
                    values={{
                      date: (s.date ?? s.preferredDate)?.toISOString().slice(0, 10) ?? "",
                      startTime: s.startTime ?? "",
                      location: s.location ?? "",
                      crew: s.crew.map((c) => c.employeeId),
                    }}
                  />
                </CardContent>
              </Card>
            )}
            <Card>
              <CardHeader><CardTitle>Wrap up</CardTitle></CardHeader>
              <CardContent><FinishShootForm shootId={s.id} driveUrl={s.driveUrl ?? ""} canComplete={s.status !== "REQUESTED"} /></CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
