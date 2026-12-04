import Link from "next/link";
import { createJob } from "@/app/actions/hiring";
import { ActionForm } from "@/components/agency/action-form";
import { jobFields } from "@/components/hiring/job-fields";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/dal";
import { Stage } from "@/lib/hiring";
import { prisma } from "@/lib/prisma";
import { humanize } from "@/lib/utils";

export default async function HiringPage() {
  await requireRole(["ADMIN", "HR"]);
  const jobs = await prisma.jobOpening.findMany({ include: { candidates: { select: { stage: true } } }, orderBy: { createdAt: "desc" } });
  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="page-title">Hiring</h1>
        <p className="text-sm text-neutral-500">
          Open roles appear on your public{" "}
          <Link href="/careers" target="_blank" className="font-semibold text-primary hover:underline">careers page</Link>. Your website can list them from{" "}
          <span className="font-mono text-xs">/api/public/jobs</span> and send applications to <span className="font-mono text-xs">/api/public/apply</span>.
        </p>
      </div>
      <div className="space-y-3">
        {jobs.length === 0 && <p className="text-sm text-neutral-500">No roles yet.</p>}
        {jobs.map((j) => (
          <Link key={j.id} href={`/hiring/jobs/${j.id}`} className="block rounded-2xl border bg-card p-4 hover:bg-accent/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">{j.title}</span>
              <Badge variant={j.status === "OPEN" ? "default" : "secondary"}>{humanize(j.status)}</Badge>
            </div>
            <p className="mt-1 text-xs text-neutral-500">{Stage.map((s) => `${humanize(s)} ${j.candidates.filter((c) => c.stage === s).length}`).join(" · ")}</p>
          </Link>
        ))}
      </div>
      <Card>
        <CardHeader><CardTitle>New role</CardTitle></CardHeader>
        <CardContent><ActionForm action={createJob} submit="Create role" fields={jobFields()} /></CardContent>
      </Card>
    </div>
  );
}
