import Link from "next/link";
import { notFound } from "next/navigation";
import { ReportFigures } from "@/components/meta/report-view";
import { Card, CardContent } from "@/components/ui/card";
import { FileLink } from "@/components/viewer/file-link";
import { AREA_LABEL } from "@/lib/agency";
import { formatDate } from "@/lib/date";
import { readSnapshot } from "@/lib/meta/report-types";
import { requireClientUser } from "@/lib/portal-session";
import { prisma } from "@/lib/prisma";
import { humanize } from "@/lib/utils";

export default async function PortalReportPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireClientUser();
  // Only this client's own reports, and only once the team has shared them.
  const r = await prisma.clientReport.findFirst({ where: { id: (await params).id, clientId: user.clientId, status: "SHARED" } });
  if (!r) notFound();
  const snapshot = readSnapshot(r.data);
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8">
      <Link href="/portal" className="eyebrow hover:underline">Back to portal</Link>
      <div>
        <h1 className="page-title">{humanize(r.cadence)} {AREA_LABEL[r.area].toLowerCase()} report</h1>
        <p className="text-sm text-neutral-500">{user.client.name} · from {formatDate(r.periodStart)}</p>
      </div>
      <Card>
        <CardContent className="space-y-3 text-sm">
          <p className="break-words whitespace-pre-wrap">{r.summary}</p>
          {r.url && <FileLink href={r.url} name="Report" className="block font-semibold text-primary hover:underline">Open the full report</FileLink>}
        </CardContent>
      </Card>
      {snapshot && <ReportFigures snapshot={snapshot} />}
      <p className="text-xs text-neutral-500">To save a copy, use your browser&apos;s Print option and choose “Save as PDF”.</p>
    </div>
  );
}
