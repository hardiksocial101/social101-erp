import { FileLink } from "@/components/viewer/file-link";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReviewReportForm } from "@/components/agency/work-forms";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { reportScope } from "@/lib/client-scope";
import { requireModule } from "@/lib/access";
import { AREA_LABEL } from "@/lib/agency";
import { clientAccess } from "@/lib/client-access";
import { formatDate, formatDateTime } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { humanize } from "@/lib/utils";

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireModule("client-reports");
  const r = await prisma.clientReport.findFirst({ where: { id, AND: [reportScope(session)] }, include: { client: true, createdBy: true } });
  if (!r) notFound();
  const a = await clientAccess(session, r.clientId);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link href="/client-reports" className="eyebrow hover:underline">Client reports</Link>
        <h1 className="page-title mt-1">{r.client.name}</h1>
        <p className="text-sm text-neutral-500">{humanize(r.cadence)} {AREA_LABEL[r.area].toLowerCase()} report from {formatDate(r.periodStart)} · by {r.createdBy.firstName}</p>
      </div>
      <Card>
        <CardContent className="space-y-3 text-sm">
          <p className="break-words whitespace-pre-wrap">{r.summary}</p>
          {r.url && <FileLink href={r.url} name="Report" className="block font-semibold text-primary hover:underline">Open the full report</FileLink>}
          {r.sharedAt && <p className="border-t pt-2 text-neutral-500">Shared {formatDateTime(r.sharedAt)}. The client sees it on their review link.</p>}
          {r.status === "RETURNED" && <p className="border-t pt-2 text-destructive">Returned: {r.reviewNote}. Submit it again from New report.</p>}
        </CardContent>
      </Card>
      {r.status === "REVIEW" && a?.canReview && (
        <Card>
          <CardHeader><CardTitle>Team leader review</CardTitle></CardHeader>
          <CardContent><ReviewReportForm reportId={r.id} /></CardContent>
        </Card>
      )}
      {r.feedbackAt && (
        <Card>
          <CardHeader><CardTitle>Client feedback · {r.rating}★</CardTitle></CardHeader>
          <CardContent className="text-sm">
            <p className="break-words whitespace-pre-wrap">{r.feedback || "No comment."}</p>
            <p className="mt-1 text-neutral-500">{r.feedbackBy} · {formatDateTime(r.feedbackAt)}</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
