import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Logo } from "@/components/brand/logo";
import { prisma } from "@/lib/prisma";
import { humanize } from "@/lib/utils";

export const metadata: Metadata = { title: "Careers · Social101", description: "Open roles at Social101" };

export default async function CareersPage() {
  await connection();
  const jobs = await prisma.jobOpening.findMany({ where: { status: "OPEN" }, orderBy: { createdAt: "desc" } });
  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 px-4 py-10">
      <Logo />
      <div>
        <p className="eyebrow">Careers</p>
        <h1 className="page-title mt-2">Come build brands <span className="accent-serif text-[1.2em]">with us</span></h1>
      </div>
      {jobs.length === 0 && <p className="text-sm text-neutral-500">No open roles right now. Please check back soon.</p>}
      {jobs.map((j) => (
        <Link key={j.id} href={`/careers/${j.slug}`} className="block rounded-2xl border bg-card p-5 transition-transform hover:-translate-y-0.5">
          <p className="text-lg font-semibold">{j.title}</p>
          <p className="text-sm text-neutral-500">{[j.team, j.location, humanize(j.type)].filter(Boolean).join(" · ")}</p>
        </Link>
      ))}
    </div>
  );
}
