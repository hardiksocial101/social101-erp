"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { verifySession } from "@/lib/dal";
import { dateOnly } from "@/lib/date";
import { getWeekRange } from "@/lib/week";

export type ReportActionState = { error?: string } | undefined;

export async function toggleTodoItem(itemId: string, completed: boolean) {
  const session = await verifySession();

  const item = await prisma.dailyTodoItem.findUnique({
    where: { id: itemId },
    include: { todoList: true },
  });
  if (!item || item.todoList.employeeId !== session.employeeId) return;

  await prisma.dailyTodoItem.update({ where: { id: itemId }, data: { completed } });
  revalidatePath("/reports");
}

export async function submitDailyReport(_state: ReportActionState, formData: FormData): Promise<ReportActionState> {
  const session = await verifySession();
  const today = dateOnly();

  const summary = String(formData.get("summary") ?? "").trim();
  const blockers = String(formData.get("blockers") ?? "").trim();
  if (!summary) {
    return { error: "Summarize what you worked on today." };
  }

  await prisma.dailyWorkReport.upsert({
    where: { employeeId_date: { employeeId: session.employeeId, date: today } },
    update: { summary, blockers: blockers || null },
    create: { employeeId: session.employeeId, date: today, summary, blockers: blockers || null },
  });

  revalidatePath("/reports");
}

export async function submitWeeklyReport(_state: ReportActionState, formData: FormData): Promise<ReportActionState> {
  const session = await verifySession();
  const { start, end } = getWeekRange();

  const summary = String(formData.get("summary") ?? "").trim();
  if (!summary) {
    return { error: "Summarize this week's work." };
  }

  await prisma.weeklyWorkReport.upsert({
    where: { employeeId_weekStartDate: { employeeId: session.employeeId, weekStartDate: start } },
    update: { summary, submittedAt: new Date() },
    create: {
      employeeId: session.employeeId,
      weekStartDate: start,
      weekEndDate: end,
      summary,
      submittedAt: new Date(),
    },
  });

  revalidatePath("/reports");
}
