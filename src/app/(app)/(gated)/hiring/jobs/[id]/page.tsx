import Link from "next/link";
import { notFound } from "next/navigation";
import { setJobStatus, updateJob } from "@/app/actions/hiring";
import { ActionForm } from "@/components/agency/action-form";
import { jobFields } from "@/components/hiring/job-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireRole } from "@/lib/dal";
import { formatDate } from "@/lib/date";
import { Stage } from "@/lib/hiring";
import { prisma } from "@/lib/prisma";
import { humanize } from "@/lib/utils";

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(["ADMIN", "HR"]);
  const job = await prisma.jobOpening.findUnique({
    where: { id: (await params).id },
    include: { candidates: { select: { id: true, name: true, stage: true, rating: true, createdAt: true, source: true }, orderBy: { createdAt: "desc" } } },
  });
  if (!job) notFound();
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/hiring" className="eyebrow hover:underline">Hiring</Link>
          <h1 className="page-title mt-1">{job.title}</h1>
          {job.status === "OPEN" && <Link href={`/careers/${job.slug}`} target="_blank" className="text-sm font-semibold text-primary hover:underline">Public page: /careers/{job.slug}</Link>}
        </div>
        <div className="flex items-center gap-2">
          <Badge>{humanize(job.status)}</Badge>
          {(["OPEN", "CLOSED", "DRAFT"] as const).filter((s) => s !== job.status).map((s) => (
            <form key={s} action={setJobStatus.bind(null, job.id, s)}><Button type="submit" size="sm" variant="outline">{s === "OPEN" ? "Publish" : s === "CLOSED" ? "Close" : "Unpublish"}</Button></form>
          ))}
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
        {Stage.map((s) => {
          const rows = job.candidates.filter((c) => c.stage === s);
          return (
            <div key={s} className="space-y-2 rounded-2xl bg-muted p-3">
              <p className="text-xs font-semibold uppercase">{humanize(s)} ({rows.length})</p>
              {rows.map((c) => (
                <Link key={c.id} href={`/hiring/candidates/${c.id}`} className="block rounded-xl border bg-card p-2 text-sm hover:bg-accent">
                  <p className="truncate font-medium">{c.name}</p>
                  <p className="text-xs text-neutral-500">{formatDate(c.createdAt)}{c.rating ? ` · ${c.rating}★` : ""}{c.source === "WEBSITE" ? " · website" : ""}</p>
                </Link>
              ))}
            </div>
          );
        })}
      </div>
      <Card className="max-w-3xl">
        <CardContent><ActionForm action={updateJob.bind(null, job.id)} submit="Save role" fields={jobFields(job)} /></CardContent>
      </Card>
    </div>
  );
}
