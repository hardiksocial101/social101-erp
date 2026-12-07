"use server";

import { revalidatePath } from "next/cache";
import { shortRange } from "@/lib/availability";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { verifySession } from "@/lib/dal";
import { countLeaveDays } from "@/lib/leave";
import { ensureLeaveBalances } from "@/lib/leave-balances";
import { leaveLedger, leaveStartMonth } from "@/lib/leave-ledger";
import { monthKey } from "@/lib/content";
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

  const type = await prisma.leaveType.findFirst({ where: { id: leaveTypeId, active: true } });
  if (!type) return { error: "Choose a leave type." };

  // From the month monthly leave starts, leave beyond what is available is allowed but unpaid.
  // Before it, the yearly balance applies as it always has.
  const key = monthKey(start);
  let beyond = 0;
  if (key >= (await leaveStartMonth())) {
    const month = (await leaveLedger([session.employeeId], key)).get(session.employeeId)?.get(leaveTypeId);
    beyond = Math.max(days - Math.max((month?.left ?? 0) - (month?.pending ?? 0), 0), 0); // other requests waiting come first
  } else {
    const year = start.getUTCFullYear();
    await ensureLeaveBalances(session.employeeId, year);
    const balance = await prisma.leaveBalance.findUnique({
      where: { employeeId_leaveTypeId_year: { employeeId: session.employeeId, leaveTypeId, year } },
    });
    const remaining = balance ? balance.allocated + balance.carriedOver - balance.used : 0;
    if (days > remaining) {
      return { error: `Not enough balance: requesting ${days} day(s), ${remaining} remaining.` };
    }
  }

  const employee = await prisma.employee.findUniqueOrThrow({
    where: { id: session.employeeId },
    select: { managerId: true, firstName: true, lastName: true },
  });

  await prisma.leaveRequest.create({
    data: { employeeId: session.employeeId, leaveTypeId, startDate: start, endDate: end, days, reason },
  });

  await notify(await resolveApproverIds(employee.managerId), {
    type: "LEAVE_REQUESTED",
    title: `${employee.firstName} ${employee.lastName} requested leave`,
    body: `${days} day(s) of ${type.name}${beyond ? `, ${beyond} of them unpaid (beyond the monthly allowance)` : ""}. ${reason}`,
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
  });

  if (decision === "APPROVED") await tellPlanners(request);

  await notify([request.employeeId], {
    type: decision === "APPROVED" ? "LEAVE_APPROVED" : "LEAVE_REJECTED",
    title: `Your leave request was ${decision.toLowerCase()}`,
    body: comments ?? undefined,
    link: "/leave",
  });

  revalidatePath("/leave");
  revalidatePath("/availability");
}

async function resolveApproverIds(managerId: string | null) {
  if (managerId) return [managerId];
  const people = await prisma.employee.findMany({ where: { user: { role: { in: ["ADMIN", "HR"] } } }, select: { id: true } });
  return people.map((p) => p.id);
}

/** The manager, the leads of the person's clients and the owners of their projects hear about approved leave. */
async function tellPlanners(request: { employeeId: string; startDate: Date; endDate: Date; employee: { firstName: string; lastName: string; managerId: string | null } }) {
  const [clients, tasks] = await Promise.all([
    prisma.client.findMany({ where: { status: "ACTIVE", allocations: { some: { employeeId: request.employeeId } } }, select: { teamLeaderId: true, accountManagerId: true } }),
    prisma.task.findMany({ where: { status: { not: "DONE" }, dueDate: { gte: request.startDate, lte: request.endDate }, assignees: { some: { employeeId: request.employeeId } } }, select: { project: { select: { ownerId: true } } } }),
  ]);
  const planners = [request.employee.managerId, ...clients.flatMap((c) => [c.teamLeaderId, c.accountManagerId]), ...tasks.map((t) => t.project.ownerId)];
  await notify(planners, {
    type: "TEAM_LEAVE",
    title: `${request.employee.firstName} ${request.employee.lastName} is on leave ${shortRange(request.startDate, request.endDate)}`,
    body: tasks.length ? `${tasks.length} of their open tasks ${tasks.length === 1 ? "falls" : "fall"} due in those dates.` : undefined,
    link: "/availability",
  }, request.employeeId);
}
