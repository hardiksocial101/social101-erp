"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireModule } from "@/lib/access";
import { JobRole } from "@/lib/agency";
import { verifySession } from "@/lib/dal";
import { sniffDocumentType } from "@/lib/documents";
import { field, readForm } from "@/lib/forms";
import { sniffImageType, sniffVideoType } from "@/lib/images";
import { canManageLearning, forRole, MAX_LESSON_FILE_BYTES } from "@/lib/learning";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";

type State = { error?: string; ok?: boolean; message?: string } | undefined;

async function manager() {
  const session = await verifySession();
  return canManageLearning(session.role) ? session : null;
}

const refresh = () => revalidatePath("/learning", "layout");

const ModuleSchema = {
  title: field.required(150, "Give the module a title."),
  summary: field.text(2000),
  category: z.enum(["ONBOARDING", "SOP", "TRAINING"]),
  jobRole: z.union([z.literal(""), z.enum(JobRole)]),
  required: z.enum(["yes", "no"]),
};

export async function saveModule(moduleId: string | null, _s: State, formData: FormData): Promise<State> {
  await requireModule("learning");
  const session = await manager();
  if (!session) return { error: "Only HR, managers and admins can change modules." };
  const v = readForm(ModuleSchema, formData);
  if (!v.ok) return { error: v.error };
  const data = { title: v.data.title, summary: v.data.summary || null, category: v.data.category, jobRole: v.data.jobRole || null, required: v.data.required === "yes" };
  if (moduleId) {
    await prisma.learningModule.update({ where: { id: moduleId }, data });
    refresh();
    return { ok: true, message: "Saved." };
  }
  const created = await prisma.learningModule.create({ data: { ...data, createdById: session.employeeId } });
  redirect(`/learning/${created.id}`);
}

export async function setPublished(moduleId: string, published: boolean) {
  await requireModule("learning");
  const session = await manager();
  if (!session) return;
  const m = await prisma.learningModule.findUnique({ where: { id: moduleId }, include: { _count: { select: { lessons: true } } } });
  if (!m || m.published === published || (published && m._count.lessons === 0)) return;
  await prisma.learningModule.update({ where: { id: moduleId }, data: { published } });
  if (published && m.required) {
    const people = await prisma.employee.findMany({ where: { status: { not: "EXITED" }, ...(m.jobRole && { jobRole: m.jobRole }) }, select: { id: true } });
    await notify(people.map((p) => p.id), { type: "LEARNING", title: `New required learning: ${m.title}`, link: `/learning/${m.id}` }, session.employeeId);
  }
  refresh();
}

export async function deleteModule(moduleId: string) {
  await requireModule("learning");
  if (!(await manager())) return;
  await prisma.learningModule.deleteMany({ where: { id: moduleId } });
  redirect("/learning");
}

const LessonSchema = {
  title: field.required(150, "Give the lesson a title."),
  body: field.text(20000),
  videoUrl: field.link,
  linkUrl: field.link,
};

export async function saveLesson(moduleId: string, lessonId: string | null, _s: State, formData: FormData): Promise<State> {
  await requireModule("learning");
  if (!(await manager())) return { error: "Only HR, managers and admins can change lessons." };
  const v = readForm(LessonSchema, formData);
  if (!v.ok) return { error: v.error };
  const file = formData.get("file");
  let attachment = {};
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_LESSON_FILE_BYTES) return { error: "Files must be 4 MB or smaller. Share longer videos as a Drive, YouTube or Loom link." };
    const fileData = new Uint8Array(await file.arrayBuffer());
    const mimeType = sniffImageType(fileData) ?? sniffVideoType(fileData) ?? sniffDocumentType(fileData, file.name);
    if (!mimeType) return { error: "Attach a PDF, image, short video, Word, Excel or PowerPoint file." };
    attachment = { fileName: file.name.slice(0, 150), mimeType, fileData };
  }
  const data = { title: v.data.title, body: v.data.body || null, videoUrl: v.data.videoUrl || null, linkUrl: v.data.linkUrl || null, ...attachment };
  const existing = lessonId ? await prisma.lesson.findFirst({ where: { id: lessonId, moduleId } }) : null;
  if (lessonId && !existing) return { error: "Lesson not found." };
  if (!data.body && !data.videoUrl && !data.linkUrl && !("fileData" in data) && !existing?.fileName) return { error: "Add some text, a video, a link or a file." };
  if (existing) await prisma.lesson.update({ where: { id: existing.id }, data });
  else {
    const last = await prisma.lesson.aggregate({ where: { moduleId }, _max: { position: true } });
    await prisma.lesson.create({ data: { ...data, moduleId, position: (last._max.position ?? 0) + 1 } });
  }
  refresh();
  return { ok: true, message: existing ? "Saved." : "Lesson added." };
}

export async function moveLessonUp(moduleId: string, lessonId: string) {
  await requireModule("learning");
  if (!(await manager())) return;
  const lessons = await prisma.lesson.findMany({ where: { moduleId }, orderBy: { position: "asc" }, select: { id: true } });
  const at = lessons.findIndex((l) => l.id === lessonId);
  if (at < 1) return;
  [lessons[at - 1], lessons[at]] = [lessons[at], lessons[at - 1]];
  await prisma.$transaction(lessons.map((l, position) => prisma.lesson.update({ where: { id: l.id }, data: { position } })));
  refresh();
}

export async function removeLesson(moduleId: string, lessonId: string) {
  await requireModule("learning");
  if (!(await manager())) return;
  await prisma.lesson.deleteMany({ where: { id: lessonId, moduleId } });
  refresh();
}

export async function setLessonDone(lessonId: string, done: boolean) {
  const session = await requireModule("learning");
  const me = await prisma.employee.findUniqueOrThrow({ where: { id: session.employeeId }, select: { jobRole: true } });
  const lesson = await prisma.lesson.findFirst({ where: { id: lessonId, module: forRole(me.jobRole) } });
  if (!lesson) return;
  const key = { lessonId, employeeId: session.employeeId };
  if (done) await prisma.lessonProgress.upsert({ where: { lessonId_employeeId: key }, update: {}, create: key });
  else await prisma.lessonProgress.deleteMany({ where: key });
  refresh();
  revalidatePath("/dashboard");
}

const ResourceSchema = {
  title: field.required(150, "Name the link."),
  url: z.string().trim().max(1000).regex(/^https?:\/\/\S+$/i, "Links must start with https://"),
  category: field.required(60, "Add a category."),
  description: field.text(1000),
  jobRole: z.union([z.literal(""), z.enum(JobRole)]),
  pinned: z.enum(["yes", "no"]),
};

export async function saveResource(resourceId: string | null, _s: State, formData: FormData): Promise<State> {
  await requireModule("resources");
  const session = await manager();
  if (!session) return { error: "Only HR, managers and admins can change links." };
  const v = readForm(ResourceSchema, formData);
  if (!v.ok) return { error: v.error };
  const data = { title: v.data.title, url: v.data.url, category: v.data.category, description: v.data.description || null, jobRole: v.data.jobRole || null, pinned: v.data.pinned === "yes" };
  if (resourceId) await prisma.resource.update({ where: { id: resourceId }, data });
  else await prisma.resource.create({ data: { ...data, addedById: session.employeeId } });
  revalidatePath("/resources");
  return { ok: true, message: resourceId ? "Saved." : "Link added." };
}

export async function removeResource(resourceId: string) {
  await requireModule("resources");
  if (!(await manager())) return;
  await prisma.resource.deleteMany({ where: { id: resourceId } });
  revalidatePath("/resources");
}
