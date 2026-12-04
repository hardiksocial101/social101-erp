import { viewOf } from "@/lib/media";
import { MediaFrame } from "@/components/viewer/media-frame";
import { FileLink } from "@/components/viewer/file-link";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { Acknowledge } from "@/components/documents/forms";
import { PrintButton } from "@/components/payroll/buttons";
import { Card, CardContent } from "@/components/ui/card";
import { verifySession } from "@/lib/dal";
import { formatDateTime } from "@/lib/date";
import { isFinanceRole } from "@/lib/modules";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

export default async function IssuedDocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await verifySession();
  const issue = await prisma.documentIssue.findUnique({
    where: { id },
    include: {
      employee: true,
      document: { select: { id: true, category: true, description: true, videoUrl: true, fileName: true, mimeType: true, requiresAck: true } },
    },
  });
  const isHr = session.role === "ADMIN" || session.role === "HR";
  const own = issue?.employeeId === session.employeeId;
  // A withdrawn copy is visible only to HR.
  if (!issue || (!isHr && (!own || issue.revokedAt))) notFound();
  // A letter that states a salary stays between that person, the admins and the accountant.
  if (issue.hasPay && !own && !isFinanceRole(session.role)) notFound();

  const { document } = issue;
  const video = document.videoUrl ? viewOf(document.videoUrl) : null;
  const letter = document.category === "LETTER";
  const settings = letter ? await getSettings() : null;

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/documents" className="eyebrow hover:underline">Documents</Link>
        {issue.renderedBody && <PrintButton />}
      </div>
      {!own && <p className="text-sm text-neutral-500 print:hidden">Copy issued to {issue.employee.firstName} {issue.employee.lastName}.</p>}

      <Card className="print:shadow-none print:ring-0">
        <CardContent className="space-y-5">
          {settings ? (
            <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
              <Logo />
              <p className="max-w-xs text-right text-xs whitespace-pre-line text-neutral-500">{[settings.name, settings.address].filter(Boolean).join("\n")}</p>
            </div>
          ) : (
            <div>
              <h1 className="page-title break-words">{issue.title}</h1>
              {document.description && <p className="mt-1 text-sm text-neutral-500">{document.description}</p>}
            </div>
          )}
          {video && (
            <div className="aspect-video w-full overflow-hidden rounded-xl border print:hidden"><MediaFrame view={video} title={issue.title} /></div>
          )}
          {document.videoUrl && !video && (
            <a href={document.videoUrl} target="_blank" rel="noreferrer noopener" className="block font-semibold break-all text-primary hover:underline">Watch the video</a>
          )}
          {issue.renderedBody && <div className="text-sm leading-relaxed break-words whitespace-pre-wrap">{issue.renderedBody}</div>}
          {document.fileName && (
            <FileLink href={`/api/documents/${document.id}/file`} mime={document.mimeType} name={document.fileName} className="block font-semibold text-primary hover:underline print:hidden">
              Open {document.fileName}
            </FileLink>
          )}
          {issue.acknowledgedAt && (
            <p className="border-t pt-3 text-xs text-neutral-500">
              Acknowledged by {issue.employee.firstName} {issue.employee.lastName} on {formatDateTime(issue.acknowledgedAt)}.
            </p>
          )}
        </CardContent>
      </Card>
      <Acknowledge issueId={issue.id} own={own && !issue.revokedAt} needed={document.requiresAck && !issue.acknowledgedAt} />
    </div>
  );
}
