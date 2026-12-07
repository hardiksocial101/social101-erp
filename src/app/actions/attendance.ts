"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { record, nameOf } from "@/lib/audit";
import { requireRole, verifySession } from "@/lib/dal";
import { AUTO_NOTE } from "@/lib/auto-checkout";
import { PENALTY_NOTE } from "@/lib/weekly-penalty";
import { istMoment, TIME } from "@/lib/work-hours";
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

export type CorrectionState = { error?: string; ok?: boolean } | undefined;

/** HR or an admin sets a person's check-in and check-out for a day, e.g. after a forgotten check-out. */
export async function correctAttendance(_state: CorrectionState, formData: FormData): Promise<CorrectionState> {
  const session = await requireRole(["ADMIN", "HR"]);
  const employeeId = String(formData.get("employeeId") ?? "");
  const day = String(formData.get("date") ?? "");
  const inAt = String(formData.get("checkIn") ?? "");
  const outAt = String(formData.get("checkOut") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { error: "Choose the date." };
  if (!TIME.test(inAt) || (outAt && !TIME.test(outAt))) return { error: "Enter times like 09:45." };
  if (outAt && outAt <= inAt) return { error: "Check-out must be after check-in." };
  const date = dateOnly(new Date(`${day}T12:00:00+05:30`));
  if (date > dateOnly()) return { error: "That date hasn't come yet." };
  const person = await prisma.employee.findUnique({ where: { id: employeeId }, select: { id: true } });
  if (!person) return { error: "Choose a person." };

  const existing = await prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId, date } } });
  const note = `Times set by ${session.name}`;
  const kept = (existing?.notes ?? "").split(" · ").filter((part) => part && !part.startsWith("Times set by") && part !== AUTO_NOTE);
  const notes = [...kept, note].join(" · ").slice(0, 500);
  const data = {
    checkIn: istMoment(date, inAt),
    checkOut: outAt ? istMoment(date, outAt) : null,
    lastActiveAt: istMoment(date, outAt || inAt),
    notes,
    // A day marked absent for a missed weekly report stays absent; the times are kept for the record.
    ...(!existing?.notes?.includes(PENALTY_NOTE) && { status: "PRESENT" }),
  };
  await prisma.attendanceRecord.upsert({ where: { employeeId_date: { employeeId, date } }, update: data, create: { employeeId, date, status: "PRESENT", ...data } });
  await record(session, "ATTENDANCE", `Set the check-in${outAt ? " and check-out" : ""} of ${await nameOf(employeeId)} for ${day}`);
  revalidatePath("/attendance");
  return { ok: true };
}
