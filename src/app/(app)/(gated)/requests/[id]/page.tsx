import { FileLink } from "@/components/viewer/file-link";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NoteForm, RequestSteps } from "@/components/agency/work-forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requestScope } from "@/lib/client-scope";
import { requireModule } from "@/lib/access";
import { REQUEST_LABEL, REQUEST_STATUS, type RequestType } from "@/lib/agency";
import { clientAccess } from "@/lib/client-access";
import { formatDate, formatDateTime } from "@/lib/date";
import { prisma } from "@/lib/prisma";

export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireModule("requests");
  const r = await prisma.workRequest.findFirst({
    where: { id, AND: [requestScope(session)] },
    include: { client: true, assignee: true, requestedBy: true, notes: { include: { author: true }, orderBy: { createdAt: "asc" } } },
  });
  if (!r) notFound();
  const a = await clientAccess(session, r.clientId);

  const doing = r.assigneeId === session.employeeId || Boolean(a?.canReview);
  const reviewing = Boolean(a?.canReview) || (r.requestedById === session.employeeId && r.assigneeId !== session.employeeId);
  const steps = [
    ...(doing && ["REQUESTED", "CHANGES"].includes(r.status) ? [{ step: "start", label: "Start", primary: false }] : []),
    ...(doing && ["REQUESTED", "IN_PROGRESS", "CHANGES"].includes(r.status) ? [{ step: "submit", label: "Submit for review", primary: true }] : []),
    ...(reviewing && r.status === "SUBMITTED" ? [{ step: "approve", label: "Approve", primary: true }] : []),
    ...(reviewing && ["SUBMITTED", "APPROVED"].includes(r.status) ? [{ step: "changes", label: "Ask for changes", primary: false }] : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href="/requests" className="eyebrow hover:underline">Requests</Link>
          <h1 className="page-title mt-1 break-words">{r.title}</h1>
          <p className="text-sm text-neutral-500">
            <Link href={`/clients/${r.clientId}`} className="hover:underline">{r.client.name}</Link> · {REQUEST_LABEL[r.type as RequestType]} · due {formatDate(r.dueDate)}
          </p>
        </div>
        <Badge variant={r.status === "CHANGES" ? "destructive" : "default"}>{REQUEST_STATUS[r.status]}</Badge>
      </div>
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Card>
          <CardHeader><CardTitle>Brief</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="break-words whitespace-pre-wrap">{r.brief || "No brief written."}</p>
            <p className="text-neutral-500">From {r.requestedBy.firstName} {r.requestedBy.lastName} to {r.assignee.firstName} {r.assignee.lastName}</p>
            {r.referenceUrl && <FileLink href={r.referenceUrl} name="Reference" className="block font-semibold text-primary hover:underline">Reference</FileLink>}
            {r.deliveryUrl && <FileLink href={r.deliveryUrl} name="Finished work" className="block font-semibold text-primary hover:underline">Open the finished work</FileLink>}
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Next step</CardTitle></CardHeader>
            <CardContent><RequestSteps requestId={r.id} steps={steps} /></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>History</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <ul className="space-y-2 text-sm">
                {r.notes.map((n) => (
                  <li key={n.id}>
                    <span className="font-medium">{n.author.firstName}</span> <span className="text-xs text-neutral-500">{formatDateTime(n.createdAt)}</span>
                    <p className="break-words whitespace-pre-wrap text-neutral-700">{n.body}</p>
                  </li>
                ))}
              </ul>
              <NoteForm key={r.notes.length} requestId={r.id} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
