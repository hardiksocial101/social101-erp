"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { verifySession } from "@/lib/dal";
import { dateOnly } from "@/lib/date";
import { dailyReportRequired } from "@/lib/gating";

export type AttendanceActionState = { error?: string } | undefined;

export async function checkIn(_state: AttendanceActionState): Promise<AttendanceActionState> {
  const session = await verifySession();
  const today = dateOnly();

  const existing = await prisma.attendanceRecord.findUnique({
    where: { employeeId_date: { employeeId: session.employeeId, date: today } },
  });
  if (existing?.checkIn) return { error: "Already checked in today." };

  await prisma.attendanceRecord.upsert({
    where: { employeeId_date: { employeeId: session.employeeId, date: today } },
    update: { checkIn: new Date(), status: "PRESENT" },
    create: { employeeId: session.employeeId, date: today, checkIn: new Date(), status: "PRESENT" },
  });

  revalidatePath("/attendance");
}

export async function checkOut(_state: AttendanceActionState): Promise<AttendanceActionState> {
  const session = await verifySession();
  const today = dateOnly();

  const existing = await prisma.attendanceRecord.findUnique({
    where: { employeeId_date: { employeeId: session.employeeId, date: today } },
  });
  if (!existing?.checkIn) return { error: "You haven't checked in yet today." };
  if (existing.checkOut) return { error: "Already checked out today." };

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

  revalidatePath("/attendance");
}
