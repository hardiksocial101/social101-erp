import Link from "next/link";
import { notFound } from "next/navigation";
import { saveAppraisal } from "@/app/actions/appraisals";
import { ScoreParts } from "@/components/agency/scorecard";
import { AppraisalForm } from "@/components/agency/appraisal-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { grade, periodOptions, periodRange, scorecards } from "@/lib/appraisal";
import { requireRole } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

export default async function AppraisalPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ period?: string }> }) {
  await requireModule("appraisals");
  const session = await requireRole(["ADMIN", "HR"]);
  const { id } = await params;
  const period = periodRange((await searchParams).period ?? "") ?? periodOptions()[0];
  const person = await prisma.employee.findUnique({ where: { id }, include: { user: true } });
  if (!person || (session.role !== "ADMIN" && person.user.role === "ADMIN")) notFound();
  const card = (await scorecards(period.key, [id])).get(id)!;
  const saved = await prisma.appraisal.findUnique({ where: { employeeId_period: { employeeId: id, period: period.key } } });
  const mayReview = session.role === "ADMIN" || id !== session.employeeId;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link href={`/appraisals?period=${period.key}`} className="eyebrow hover:underline">Appraisals · {period.label}</Link>
        <h1 className="page-title mt-1">{person.firstName} {person.lastName}</h1>
        <p className="text-sm text-neutral-500">{person.designation}</p>
      </div>
      <Card>
        <CardHeader><CardTitle>{card.total === null ? "Nothing to score yet" : `${card.total}/100 · ${grade(card.total)}`}</CardTitle></CardHeader>
        <CardContent><ScoreParts parts={card.parts} /></CardContent>
      </Card>
      {mayReview ? (
        <Card>
          <CardHeader><CardTitle>Your review</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {saved && Math.round(saved.total) !== card.total && <p className="text-xs text-neutral-500">The saved score was {Math.round(saved.total)}. Saving again takes today&apos;s figures.</p>}
            <AppraisalForm action={saveAppraisal.bind(null, id, period.key)} adjustment={saved?.adjustment ?? 0} comments={saved?.comments ?? ""} shared={Boolean(saved?.sharedAt)} />
          </CardContent>
        </Card>
      ) : <p className="text-sm text-neutral-500">An admin does your appraisal.</p>}
    </div>
  );
}
