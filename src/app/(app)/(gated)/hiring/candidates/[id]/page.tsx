import { FileLink } from "@/components/viewer/file-link";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteCandidate, updateCandidate } from "@/app/actions/hiring";
import { ActionForm } from "@/components/agency/action-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { formatDateTime } from "@/lib/date";
import { Stage } from "@/lib/hiring";
import { prisma } from "@/lib/prisma";
import { humanize } from "@/lib/utils";

export default async function CandidatePage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("hiring");
  const c = await prisma.candidate.findUnique({
    where: { id: (await params).id },
    select: { id: true, name: true, email: true, phone: true, portfolioUrl: true, message: true, resumeName: true, resumeMime: true, stage: true, rating: true, notes: true, createdAt: true, job: true },
  });
  if (!c) notFound();
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link href={`/hiring/jobs/${c.job.id}`} className="eyebrow hover:underline">{c.job.title}</Link>
        <h1 className="page-title mt-1">{c.name}</h1>
        <p className="text-sm text-neutral-500">{c.email}{c.phone && ` · ${c.phone}`} · applied {formatDateTime(c.createdAt)}</p>
      </div>
      <Card>
        <CardContent className="space-y-3 text-sm">
          {c.resumeName && <FileLink href={`/api/resumes/${c.id}`} mime={c.resumeMime} name={c.resumeName} className="block font-semibold text-primary hover:underline">Resume: {c.resumeName}</FileLink>}
          {c.portfolioUrl && <FileLink href={c.portfolioUrl} name="Portfolio" className="block break-all font-semibold text-primary hover:underline">Portfolio</FileLink>}
          <p className="break-words whitespace-pre-wrap">{c.message || "No message."}</p>
          {c.stage === "HIRED" && <Button variant="outline" nativeButton={false} render={<Link href="/employees/new">Create their employee record</Link>} />}
        </CardContent>
      </Card>
      <Card>
        <CardContent>
          <ActionForm action={updateCandidate.bind(null, c.id)} submit="Save" fields={[
            { name: "stage", label: "Stage", type: "select", options: Stage.map((s) => [s, humanize(s)]), defaultValue: c.stage },
            { name: "rating", label: "Rating", type: "select", options: [["", "Not rated"], ...[1, 2, 3, 4, 5].map((n) => [String(n), `${n} of 5`] as [string, string])], defaultValue: c.rating ? String(c.rating) : "" },
            { name: "notes", label: "Interview notes", type: "textarea", defaultValue: c.notes ?? "" },
          ]} />
        </CardContent>
      </Card>
      <form action={deleteCandidate.bind(null, c.id)}><Button type="submit" variant="ghost" size="sm">Delete this application and resume</Button></form>
    </div>
  );
}
