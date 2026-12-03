import { createDocument } from "@/app/actions/documents";
import { DocumentForm } from "@/components/documents/forms";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/dal";

export default async function NewDocumentPage() {
  await requireRole(["ADMIN", "HR"]);
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="page-title">New document</h1>
      <Card>
        <CardContent>
          <DocumentForm action={createDocument} submitLabel="Create document" />
        </CardContent>
      </Card>
    </div>
  );
}
