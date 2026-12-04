"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { record } from "@/lib/audit";
import { requireModule } from "@/lib/access";
import { receiveApplication } from "@/lib/applications";
import { field, readForm } from "@/lib/forms";
import { slugify, Stage } from "@/lib/hiring";
import { formTicketProblem } from "@/lib/form-ticket";
import { prisma } from "@/lib/prisma";
import { EmploymentType } from "@/lib/validations/employee";

type State = { error?: string; ok?: boolean; message?: string } | undefined;


const JobSchema = {
  title: field.required(120, "Give the role a title."),
  team: field.text(80),
  location: field.text(80),
  type: z.enum(EmploymentType),
  description: field.required(8000, "Describe the role."),
};

export async function createJob(_s: State, formData: FormData): Promise<State> {
  await requireModule("hiring");
  const v = readForm(JobSchema, formData);
  if (!v.ok) return { error: v.error };
  const base = slugify(v.data.title);
  let slug = base;
  for (let n = 2; await prisma.jobOpening.findUnique({ where: { slug } }); n++) slug = `${base}-${n}`;
  const job = await prisma.jobOpening.create({ data: { ...v.data, team: v.data.team || null, location: v.data.location || null, slug } });
  redirect(`/hiring/jobs/${job.id}`);
}

export async function updateJob(jobId: string, _s: State, formData: FormData): Promise<State> {
  await requireModule("hiring");
  const v = readForm(JobSchema, formData);
  if (!v.ok) return { error: v.error };
  await prisma.jobOpening.update({ where: { id: jobId }, data: { ...v.data, team: v.data.team || null, location: v.data.location || null } });
  revalidatePath(`/hiring/jobs/${jobId}`);
  return { ok: true };
}

export async function setJobStatus(jobId: string, status: "DRAFT" | "OPEN" | "CLOSED") {
  await requireModule("hiring");
  if (!["DRAFT", "OPEN", "CLOSED"].includes(status)) return;
  await prisma.jobOpening.update({ where: { id: jobId }, data: { status } });
  revalidatePath("/hiring", "layout");
}

export async function updateCandidate(candidateId: string, _s: State, formData: FormData): Promise<State> {
  await requireModule("hiring");
  const v = readForm({ stage: z.enum(Stage), rating: z.union([z.literal(""), z.coerce.number().int().min(1).max(5)]), notes: field.text(6000) }, formData);
  if (!v.ok) return { error: v.error };
  await prisma.candidate.update({ where: { id: candidateId }, data: { stage: v.data.stage, rating: v.data.rating || null, notes: v.data.notes || null } });
  revalidatePath("/hiring", "layout");
  return { ok: true };
}

export async function deleteCandidate(candidateId: string) {
  const session = await requireModule("hiring");
  const c = await prisma.candidate.delete({ where: { id: candidateId } });
await record(session, "DELETED", `Deleted the application of ${c.name}`);
    redirect(`/hiring/jobs/${c.jobId}`);
}

/** Public: the form on our careers page. */
export async function apply(slug: string, _s: State, formData: FormData): Promise<State> {
  const problem = formTicketProblem(formData.get("ticket"));
  if (problem) return { error: problem };
  const result = await receiveApplication(slug, formData, "CAREERS_PAGE");
  return "error" in result ? { error: result.error } : { ok: true, message: "Thank you. Your application has been received." };
}
