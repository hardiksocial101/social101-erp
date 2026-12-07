"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { verifySession } from "@/lib/dal";
import { dateOnly } from "@/lib/date";
import { dailyReportRequired } from "@/lib/gating";
import { recordInTime } from "@/lib/in-time";

export type AttendanceActionState = { error?: string } | undefined;

export async function checkIn(_state: AttendanceActionState): Promise<AttendanceActionState> {
  const session = await verifySession();
  const today = dateOnly();

  const existing = await prisma.attendanceRecord.findUnique({
    where: { employeeId_date: { employeeId: session.employeeId, date: today } },
  });
  if (existing?.checkIn) return { error: "Already checked in today." };
  await recordInTime(session.employeeId);
  revalidatePath("/", "layout");
}

export async function checkOut(_state: AttendanceActionState): Promise<AttendanceActionState> {
  const session = await verifySession();
  const today = dateOnly();

  let existing = await prisma.attendanceRecord.findUnique({
    where: { employeeId_date: { employeeId: session.employeeId, date: today } },
  });
  if (existing?.checkOut) return { error: "Already checked out today." };
  if (!existing?.checkIn) {
    // No in-time was caught (for example, signed in since an earlier day): the moment today's plan
    // was saved is the best record of arriving.
    const plan = await prisma.dailyTodoList.findUnique({ where: { employeeId_date: { employeeId: session.employeeId, date: today } }, select: { submittedAt: true } });
    if (!plan?.submittedAt) return { error: "There's no in-time for today. Press Check in first." };
    await recordInTime(session.employeeId, plan.submittedAt);
    existing = (await prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: session.employeeId, date: today } } }))!;
  }

  if (await dailyReportRequired(session.role)) {
    const report = await prisma.dailyWorkReport.findUnique({
      where: { employeeId_date: { employeeId: session.employeeId, date: today } },
    });
    if (!report) {
      return { error: "Submit today's work report before checking out." };
    }
  }

  await prisma.attendanceRecord.update({
    where: { id: existing.id },
    data: { checkOut: new Date() },
  });

  revalidatePath("/", "layout");
}
