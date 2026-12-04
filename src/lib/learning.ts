import "server-only";

import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/session";

export const LEARNING_CATEGORIES = [["ONBOARDING", "Onboarding"], ["SOP", "SOPs"], ["TRAINING", "Training"]] as const;
export const LEARNING_LABEL: Record<string, string> = Object.fromEntries(LEARNING_CATEGORIES);
export const MAX_LESSON_FILE_BYTES = 4 * 1024 * 1024;

/** Admins, HR and managers write the modules and see how the team is getting on. */
export const canManageLearning = (role: SessionPayload["role"]) => role === "ADMIN" || role === "HR" || role === "MANAGER";

/** Published modules meant for someone in this function. */
export const forRole = (jobRole: string | null) => ({ published: true, OR: [{ jobRole: null }, ...(jobRole ? [{ jobRole }] : [])] });

/** The modules open to a person, each with how far they've got. */
export async function myModules(employeeId: string) {
  const me = await prisma.employee.findUniqueOrThrow({ where: { id: employeeId }, select: { jobRole: true, dateOfJoining: true } });
  const modules = await prisma.learningModule.findMany({
    where: forRole(me.jobRole),
    select: { id: true, title: true, summary: true, category: true, required: true, lessons: { select: { id: true, progress: { where: { employeeId }, select: { lessonId: true } } } } },
    orderBy: [{ required: "desc" }, { title: "asc" }],
  });
  const isNew = me.dateOfJoining.getTime() > Date.now() - 60 * 86_400_000;
  return {
    isNew,
    modules: modules.map((m) => ({ ...m, total: m.lessons.length, done: m.lessons.filter((l) => l.progress.length).length })),
  };
}
