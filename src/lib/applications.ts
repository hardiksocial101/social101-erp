import "server-only";

import { z } from "zod";
import { sniffDocumentType } from "@/lib/documents";
import { allowAttempt, clientIp } from "@/lib/login-throttle";
import { appLink, sendMail } from "@/lib/mail";
import { notify } from "@/lib/notify";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { protectBytes } from "@/lib/vault";
import { warnOnce } from "@/lib/warn";

const MAX_RESUME_BYTES = 2 * 1024 * 1024;
const DAILY_LIMIT = 100;

const Application = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email.").max(150),
  phone: z.string().trim().max(30),
  portfolioUrl: z.string().trim().max(500).refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), "Links must start with https://"),
  message: z.string().trim().max(4000),
});

/** One path for applications from our careers page and from the company website. */
export async function receiveApplication(slug: string, formData: FormData, source: "CAREERS_PAGE" | "WEBSITE") {
  // A field people never see; only form-filling bots complete it.
  if (String(formData.get("company_website") ?? "")) return { ok: true } as const;
  const ip = (await clientIp()).slice(0, 45);
  const website = source === "WEBSITE";
  if (!(await allowAttempt([{ key: `apply:${ip}`, limit: website ? 40 : 5 }, { key: `apply-${source}:all`, limit: 30 }]))) {
    return { error: "Too many applications from here. Please try again later." } as const;
  }
  // However they arrive, a day's resumes can't fill the database.
  if ((await prisma.candidate.count({ where: { createdAt: { gte: new Date(Date.now() - 86_400_000) }, source: { in: ["CAREERS_PAGE", "WEBSITE"] } } })) >= DAILY_LIMIT) {
    const hr = await prisma.employee.findMany({ where: { user: { role: { in: ["HR", "ADMIN"] } } }, select: { id: true } });
    await warnOnce("apply-day", hr.map((p) => p.id), "Job applications are paused: today's limit has been reached", "/hiring");
    return { error: "We've had a lot of applications today. Please try again tomorrow." } as const;
  }
  const job = await prisma.jobOpening.findFirst({ where: { slug, status: "OPEN" } });
  if (!job) return { error: "This role is no longer open." } as const;
  const v = Application.safeParse(Object.fromEntries(["name", "email", "phone", "portfolioUrl", "message"].map((k) => [k, formData.get(k) ?? ""])));
  if (!v.success) return { error: v.error.issues[0]?.message ?? "Check the form." } as const;

  const file = formData.get("resume");
  if (!(file instanceof File) || file.size === 0) return { error: "Attach your resume." } as const;
  if (file.size > MAX_RESUME_BYTES) return { error: "The resume must be 2 MB or smaller." } as const;
  const resumeData = new Uint8Array(await file.arrayBuffer());
  const resumeMime = sniffDocumentType(resumeData, file.name);
  if (!resumeMime || resumeMime.startsWith("image/")) return { error: "Attach your resume as a PDF or Word file." } as const;

  // The same person applying again to the same role updates their application.
  const existing = await prisma.candidate.findFirst({ where: { jobId: job.id, email: v.data.email } });
  const data = {
    name: v.data.name,
    phone: v.data.phone || null,
    portfolioUrl: v.data.portfolioUrl || null,
    message: v.data.message || null,
    resumeName: file.name.slice(0, 150),
    resumeMime,
    resumeData: await protectBytes(resumeData),
  };
  const candidate = existing
    ? await prisma.candidate.update({ where: { id: existing.id }, data })
    : await prisma.candidate.create({ data: { ...data, jobId: job.id, email: v.data.email, source } });

  // A resubmission is only worth another alert when the resume itself has changed.
  if (!existing?.resumeData || Buffer.compare(existing.resumeData, resumeData) !== 0) {
    const hr = await prisma.employee.findMany({ where: { user: { role: { in: ["HR", "ADMIN"] } } }, select: { id: true } });
    await notify(hr.map((p) => p.id), { type: "CANDIDATE", title: `${existing ? "Updated application" : "Application"} for ${job.title}: ${candidate.name}`, link: `/hiring/candidates/${candidate.id}` });
  }
  if (!existing) {
    const company = (await getSettings()).name;
    after(async () => {
      try {
        await sendMail({ to: v.data.email, subject: `We received your application: ${job.title}`, text: `Hi ${v.data.name},\n\nThanks for applying for ${job.title} at ${company}. We'll be in touch if your profile matches.` });
      } catch (error) {
        console.error("Application email not sent:", error instanceof Error ? error.message : error);
      }
    });
  }
  return { ok: true, link: appLink(`/careers/${job.slug}`) } as const;
}
