import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { reportScope } from "@/lib/client-scope";
import { requireModule } from "@/lib/access";
import { AREA_LABEL } from "@/lib/agency";
import { formatDate } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { humanize } from "@/lib/utils";

export default async function ClientReportsPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const session = await requireModule("client-reports");
  const { client } = await searchParams;
  const reports = await prisma.clientReport.findMany({
    where: { ...(client && { clientId: client }), AND: [reportScope(session)] },
    include: { client: { select: { name: true } }, createdBy: true },
    orderBy: [{ periodStart: "desc" }, { createdAt: "desc" }],
    take: 100,
  });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Client reports</h1>
          <p className="text-sm text-neutral-500">Weekly reports are due Monday; monthly reports by the 5th.</p>
        </div>
        <Button nativeButton={false} render={<Link href={`/client-reports/new${client ? `?client=${client}` : ""}`}>New report</Link>} />
      </div>
      {reports.length === 0 && <p className="text-sm text-neutral-500">No reports yet.</p>}
      <div className="space-y-2">
        {reports.map((r) => (
          <Link key={r.id} href={`/client-reports/${r.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 hover:bg-accent/50">
            <div>
              <p className="text-sm font-semibold">{r.client.name} · {AREA_LABEL[r.area]} · {humanize(r.cadence)}</p>
              <p className="text-xs text-neutral-500">From {formatDate(r.periodStart)} · {r.createdBy.firstName} {r.createdBy.lastName}</p>
            </div>
            <div className="flex items-center gap-2">
              {r.rating && <span className="text-sm font-semibold text-primary">{r.rating}★</span>}
              <Badge variant={r.status === "RETURNED" ? "destructive" : r.status === "REVIEW" ? "secondary" : "default"}>
                {r.status === "REVIEW" ? "Waiting for review" : humanize(r.status)}
              </Badge>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
