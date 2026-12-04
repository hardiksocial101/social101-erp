"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole, verifySession } from "@/lib/dal";
import { issueTo, statesSalary } from "@/lib/document-issue";
import { DocumentCategory, JOINING_LETTER, MAX_FILE_BYTES, sniffDocumentType } from "@/lib/documents";
import { isFinanceRole } from "@/lib/modules";
import { prisma } from "@/lib/prisma";

export type DocumentState = { error?: string; ok?: boolean; message?: string } | undefined;

const DocumentSchema = z.object({
  title: z.string().trim().min(1, "Give the document a title.").max(200),
  category: z.enum(DocumentCategory),
  description: z.string().trim().max(2000),
  body: z.string().max(12000, "Keep the text under 12,000 characters, or attach it as a PDF."),
  videoUrl: z.string().trim().max(1000).refine((v) => v === "" || /^https:\/\/\S+$/i.test(v), "Video links must start with https://"),
});

async function parse(formData: FormData) {
  const v = DocumentSchema.safeParse({
    title: formData.get("title"),
    category: formData.get("category"),
    description: formData.get("description") ?? "",
    body: formData.get("body") ?? "",
    videoUrl: formData.get("videoUrl") ?? "",
  });
  if (!v.success) return { error: v.error.issues[0]?.message ?? "Invalid input." } as const;

  const file = formData.get("file");
  let attachment = {};
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_FILE_BYTES) return { error: "Files must be 4 MB or smaller. Share large videos as a link." } as const;
    const fileData = new Uint8Array(await file.arrayBuffer());
    const mimeType = sniffDocumentType(fileData, file.name);
    if (!mimeType) return { error: "Attach a PDF, Word, Excel, PowerPoint, PNG or JPG file." } as const;
    attachment = { fileName: file.name.slice(0, 150), mimeType, fileSize: fileData.byteLength, fileData };
  }

  return {
    data: {
      title: v.data.title,
      category: v.data.category,
      description: v.data.description || null,
      body: v.data.body.trim() ? v.data.body : null,
      videoUrl: v.data.videoUrl || null,
      requiresAck: formData.get("requiresAck") === "on",
      forNewStaff: formData.get("forNewStaff") === "on",
      ...attachment,
    },
  } as const;
}

export async function createDocument(_state: DocumentState, formData: FormData): Promise<DocumentState> {
  await requireRole(["ADMIN", "HR"]);
  const parsed = await parse(formData);
  if ("error" in parsed) return { error: parsed.error };
  const { data } = parsed;
  if (!data.body && !data.videoUrl && !("fileData" in data)) return { error: "Add some text, a file or a video link." };
  const document = await prisma.document.create({ data });
  revalidatePath("/documents");
  redirect(`/documents/${document.id}`);
}

export async function updateDocument(id: string, _state: DocumentState, formData: FormData): Promise<DocumentState> {
  await requireRole(["ADMIN", "HR"]);
  const parsed = await parse(formData);
  if ("error" in parsed) return { error: parsed.error };
  await prisma.document.update({ where: { id }, data: parsed.data });
  revalidatePath(`/documents/${id}`);
  revalidatePath("/documents");
  return { ok: true, message: "Saved. Copies already issued keep their original text." };
}

export async function addJoiningLetter() {
  await requireRole(["ADMIN", "HR"]);
  const document = await prisma.document.create({
    data: { title: "Joining letter", category: "LETTER", description: "Appointment letter. Review the wording before use.", body: JOINING_LETTER },
  });
  redirect(`/documents/${document.id}`);
}

export async function issueDocument(id: string, _state: DocumentState, formData: FormData): Promise<DocumentState> {
  const session = await requireRole(["ADMIN", "HR"]);
  const ids =
    formData.get("everyone") === "on"
      ? (await prisma.employee.findMany({ where: { status: { not: "EXITED" } }, select: { id: true } })).map((e) => e.id)
      : formData.getAll("employeeIds").map(String);
  if (ids.length === 0) return { error: "Choose at least one person." };
  const template = await prisma.document.findUnique({ where: { id }, select: { body: true } });
  if (statesSalary(template?.body ?? null) && !isFinanceRole(session.role)) return { error: "This letter prints the salary, so an admin has to issue it." };
  const count = await issueTo(id, ids, session.employeeId);
  revalidatePath(`/documents/${id}`);
  revalidatePath("/documents");
  return { ok: true, message: count ? `Issued to ${count} ${count === 1 ? "person" : "people"}.` : "Everyone selected already has it." };
}

export async function revokeIssue(issueId: string) {
  await requireRole(["ADMIN", "HR"]);
  const issue = await prisma.documentIssue.update({ where: { id: issueId }, data: { revokedAt: new Date() } });
  revalidatePath(`/documents/${issue.documentId}`);
}

export async function setArchived(id: string, archived: boolean) {
  await requireRole(["ADMIN", "HR"]);
  await prisma.document.update({ where: { id }, data: { archivedAt: archived ? new Date() : null, ...(archived && { forNewStaff: false }) } });
  revalidatePath(`/documents/${id}`);
  revalidatePath("/documents");
}

/** Only the recipient can record that they opened or accepted their own copy. */
export async function markViewed(issueId: string) {
  const session = await verifySession();
  await prisma.documentIssue.updateMany({
    where: { id: issueId, employeeId: session.employeeId, viewedAt: null, revokedAt: null },
    data: { viewedAt: new Date() },
  });
}

export async function acknowledge(issueId: string) {
  const session = await verifySession();
  await prisma.documentIssue.updateMany({
    where: { id: issueId, employeeId: session.employeeId, acknowledgedAt: null, revokedAt: null },
    data: { acknowledgedAt: new Date() },
  });
  revalidatePath(`/documents/view/${issueId}`);
  revalidatePath("/documents");
}
