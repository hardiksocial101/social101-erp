import { FileLink } from "@/components/viewer/file-link";
import Link from "next/link";
import { notFound } from "next/navigation";
import { revokeIssue, setArchived, updateDocument } from "@/app/actions/documents";
import { DocumentForm, IssueForm } from "@/components/documents/forms";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/dal";
import { formatDate } from "@/lib/date";
import { isFinanceRole } from "@/lib/modules";
import { prisma } from "@/lib/prisma";

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireRole(["ADMIN", "HR"]);
  const document = await prisma.document.findUnique({
    where: { id },
    select: {
      id: true, title: true, category: true, description: true, body: true, videoUrl: true, requiresAck: true, forNewStaff: true, fileName: true, mimeType: true, archivedAt: true,
      issues: { where: { revokedAt: null }, include: { employee: true }, orderBy: { issuedAt: "desc" } },
    },
  });
  if (!document) notFound();
  const people = await prisma.employee.findMany({ where: { status: { not: "EXITED" } }, orderBy: { firstName: "asc" } });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/documents" className="eyebrow hover:underline">Documents</Link>
          <h1 className="page-title mt-1 break-words">{document.title}</h1>
          {document.fileName && (
            <FileLink href={`/api/documents/${document.id}/file`} mime={document.mimeType} name={document.fileName} className="text-sm font-semibold text-primary hover:underline">
              Open {document.fileName}
            </FileLink>
          )}
        </div>
        <form action={setArchived.bind(null, document.id, !document.archivedAt)}>
          <Button type="submit" variant="outline">{document.archivedAt ? "Restore" : "Archive"}</Button>
        </form>
      </div>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Card>
          <CardHeader><CardTitle>Content</CardTitle></CardHeader>
          <CardContent>
            <DocumentForm
              action={updateDocument.bind(null, document.id)}
              values={{
                title: document.title, category: document.category, description: document.description ?? "", body: document.body ?? "",
                videoUrl: document.videoUrl ?? "", requiresAck: document.requiresAck, forNewStaff: document.forNewStaff, fileName: document.fileName,
              }}
              submitLabel="Save"
            />
          </CardContent>
        </Card>

        <div className="space-y-6">
          {!document.archivedAt && (
            <Card>
              <CardHeader><CardTitle>Issue to staff</CardTitle></CardHeader>
              <CardContent>
                <IssueForm documentId={document.id} people={people.map((p) => ({ id: p.id, name: `${p.firstName} ${p.lastName}` }))} />
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader><CardTitle>Issued ({document.issues.length})</CardTitle></CardHeader>
            <CardContent>
              {document.issues.length === 0 ? (
                <p className="text-sm text-neutral-500">Not issued to anyone yet.</p>
              ) : (
                <ul className="divide-y">
                  {document.issues.map((i) => (
                    <li key={i.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <div>
                        {i.hasPay && i.employeeId !== session.employeeId && !isFinanceRole(session.role) ? (
                          <span className="font-medium">{i.employee.firstName} {i.employee.lastName} <span className="text-xs font-normal text-neutral-500">· states salary</span></span>
                        ) : (
                          <Link href={`/documents/view/${i.id}`} className="font-medium hover:underline">
                            {i.employee.firstName} {i.employee.lastName}
                          </Link>
                        )}
                        <p className="text-xs text-neutral-500">
                          {i.acknowledgedAt ? `Acknowledged ${formatDate(i.acknowledgedAt)}` : i.viewedAt ? "Opened, not acknowledged" : "Not opened yet"}
                        </p>
                      </div>
                      <form action={revokeIssue.bind(null, i.id)}>
                        <Button type="submit" size="xs" variant="ghost">Withdraw</Button>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
