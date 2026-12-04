import Link from "next/link";
import { notFound } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { ApplyForm } from "@/components/hiring/apply-form";
import { Card, CardContent } from "@/components/ui/card";
import { newFormTicket } from "@/lib/form-ticket";
import { prisma } from "@/lib/prisma";
import { humanize } from "@/lib/utils";

export default async function RolePage({ params }: { params: Promise<{ slug: string }> }) {
  const job = await prisma.jobOpening.findFirst({ where: { slug: (await params).slug, status: "OPEN" } });
  if (!job) notFound();
  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 px-4 py-10">
      <Logo />
      <div>
        <Link href="/careers" className="eyebrow hover:underline">All roles</Link>
        <h1 className="page-title mt-2">{job.title}</h1>
        <p className="text-sm text-neutral-500">{[job.team, job.location, humanize(job.type)].filter(Boolean).join(" · ")}</p>
      </div>
      <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">{job.description}</p>
      <Card><CardContent><ApplyForm slug={job.slug} ticket={newFormTicket()} /></CardContent></Card>
    </div>
  );
}
