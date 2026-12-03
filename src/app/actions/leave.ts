"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { verifySession } from "@/lib/dal";
import { countLeaveDays } from "@/lib/leave";
import { ensureLeaveBalances } from "@/lib/leave-balances";
import { LeaveRequestSchema } from "@/lib/validations/leave";

export type LeaveActionState = { error?: string } | undefined;

export async function requestLeave(_state: LeaveActionState, formData: FormData): Promise<LeaveActionState> {
  const session = await verifySession();

  const validated = LeaveRequestSchema.safeParse({
    leaveTypeId: formData.get("leaveTypeId"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    reason: formData.get("reason"),
  });
  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? "Invalid input." };
  }
  const { leaveTypeId, startDate, endDate, reason } = validated.data;

  const start = new Date(startDate);
  const end = new Date(endDate);
  const days = countLeaveDays(start, end);
  if (days <= 0) {
    return { error: "Selected range has no working days." };
  }

  const year = start.getUTCFullYear();
  await ensureLeaveBalances(session.employeeId, year);
  const balance = await prisma.leaveBalance.findUnique({
    where: { employeeId_leaveTypeId_year: { employeeId: session.employeeId, leaveTypeId, year } },
  });
  const remaining = balance ? balance.allocated + balance.carriedOver - balance.used : 0;
  if (days > remaining) {
    return { error: `Not enough balance: requesting ${days} day(s), ${remaining} remaining.` };
  }

  const employee = await prisma.employee.findUniqueOrThrow({
    where: { id: session.employeeId },
    select: { managerId: true, firstName: true, lastName: true },
  });

  await prisma.leaveRequest.create({
    data: { employeeId: session.employeeId, leaveTypeId, startDate: start, endDate: end, days, reason },
  });

  const approverUserIds = await resolveApproverUserIds(employee.managerId);
  await notifyUsers(approverUserIds, {
    type: "LEAVE_REQUESTED",
    title: `${employee.firstName} ${employee.lastName} requested leave`,
    body: `${days} day(s), ${reason}`,
    link: "/leave",
  });

  revalidatePath("/leave");
}

export async function decideLeaveRequest(
  requestId: string,
  decision: "APPROVED" | "REJECTED",
  _state: LeaveActionState,
  formData: FormData
): Promise<LeaveActionState> {
  const session = await verifySession();

  const request = await prisma.leaveRequest.findUnique({
    where: { id: requestId },
    include: { employee: true },
  });
  if (!request) return { error: "Leave request not found." };
  if (request.status !== "PENDING") return { error: "This request has already been decided." };

  const canDecide =
    session.role === "ADMIN" || session.role === "HR" || request.employee.managerId === session.employeeId;
  if (!canDecide) return { error: "You are not authorized to decide this request." };
  if (request.employeeId === session.employeeId && session.role !== "ADMIN") {
    return { error: "Someone else has to decide your own request." };
  }

  const comments = (formData.get("comments") as string | null)?.trim() || null;

  await prisma.$transaction(async (tx) => {
    await tx.leaveRequest.update({
      where: { id: requestId },
      data: { status: decision, approverId: session.employeeId, approvedAt: new Date(), comments },
    });

    if (decision === "APPROVED") {
      const year = request.startDate.getUTCFullYear();
      await tx.leaveBalance.upsert({
        where: {
          employeeId_leaveTypeId_year: {
            employeeId: request.employeeId,
            leaveTypeId: request.leaveTypeId,
            year,
          },
        },
        update: { used: { increment: request.days } },
        create: {
          employeeId: request.employeeId,
          leaveTypeId: request.leaveTypeId,
          year,
          allocated: 0,
          used: request.days,
        },
      });
    }

    await tx.notification.create({
      data: {
        userId: request.employee.userId,
        type: decision === "APPROVED" ? "LEAVE_APPROVED" : "LEAVE_REJECTED",
        title: `Your leave request was ${decision.toLowerCase()}`,
        body: comments ?? undefined,
        link: "/leave",
      },
    });
  });

  revalidatePath("/leave");
}

async function resolveApproverUserIds(managerId: string | null) {
  if (managerId) {
    const manager = await prisma.employee.findUnique({ where: { id: managerId }, select: { userId: true } });
    if (manager) return [manager.userId];
  }
  const hrAndAdmins = await prisma.user.findMany({
    where: { role: { in: ["ADMIN", "HR"] } },
    select: { id: true },
  });
  return hrAndAdmins.map((u) => u.id);
}

async function notifyUsers(userIds: string[], data: { type: string; title: string; body?: string; link?: string }) {
  if (userIds.length === 0) return;
  await prisma.notification.createMany({
    data: userIds.map((userId) => ({ userId, ...data })),
  });
}
