"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { record } from "@/lib/audit";
import { shortRange } from "@/lib/availability";
import { verifySession } from "@/lib/dal";
import { dateOnly } from "@/lib/date";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/session";
import { wfhDays } from "@/lib/wfh";

export type WfhState = { error?: string; ok?: boolean } | undefined;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Choose the dates." });
const Input = z.object({
  startDate: day,
  endDate: day,
  reason: z.string().trim().min(3, { message: "Give a short reason." }).max(300),
  employeeId: z.string().optional(),
});

const MAX_DAYS = 31;

/** HR and admins decide any request; a manager decides those of the people who report to them. Nobody decides their own, except an admin. */
function canDecide(session: SessionPayload, request: { employeeId: string; employee: { managerId: string | null } }) {
  if (session.role === "ADMIN") return true;
  if (request.employeeId === session.employeeId) return false;
  return session.role === "HR" || request.employee.managerId === session.employeeId;
}

async function approverIds(managerId: string | null) {
  if (managerId) return [managerId];
  return (await prisma.employee.findMany({ where: { status: { not: "EXITED" }, user: { role: { in: ["ADMIN", "HR"] } } }, select: { id: true } })).map((p) => p.id);
}

/** The manager and the leads of the person's clients hear that someone will be working from home. */
async function tellPlanners(request: { employeeId: string; startDate: Date; endDate: Date; employee: { firstName: string; lastName: string; managerId: string | null } }, except: string) {
  const clients = await prisma.client.findMany({ where: { status: "ACTIVE", allocations: { some: { employeeId: request.employeeId } } }, select: { teamLeaderId: true, accountManagerId: true } });
  await notify([request.employee.managerId, ...clients.flatMap((c) => [c.teamLeaderId, c.accountManagerId])], {
    type: "TEAM_WFH",
    title: `${request.employee.firstName} ${request.employee.lastName} is working from home ${shortRange(request.startDate, request.endDate)}`,
    link: "/wfh",
  }, except);
}

/**
 * Asks to work from home on some days. HR and admins can also record it for someone, which is
 * approved at once (an admin's own request is too, as nobody sits above them).
 */
export async function requestWfh(_state: WfhState, formData: FormData): Promise<WfhState> {
  const session = await verifySession();
  const parsed = Input.safeParse({ startDate: formData.get("startDate"), endDate: formData.get("endDate"), reason: formData.get("reason"), employeeId: String(formData.get("employeeId") ?? "") || undefined });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  const { startDate, endDate, reason } = parsed.data;

  const onBehalf = Boolean(parsed.data.employeeId) && parsed.data.employeeId !== session.employeeId;
  if (onBehalf && session.role !== "ADMIN" && session.role !== "HR") return { error: "Only HR and admins can record this for someone else." };
  const employee = await prisma.employee.findFirst({
    where: { id: onBehalf ? parsed.data.employeeId : session.employeeId, status: { not: "EXITED" } },
    select: { id: true, firstName: true, lastName: true, managerId: true, user: { select: { role: true } } },
  });
  if (!employee) return { error: "Choose a person." };

  const start = new Date(startDate);
  const end = new Date(endDate);
  const today = dateOnly();
  if (end < start) return { error: "The last day can't be before the first." };
  if (start < today && !onBehalf) return { error: "Choose today or a later day." };
  if ((end.getTime() - start.getTime()) / 86_400_000 >= MAX_DAYS) return { error: `Ask for up to ${MAX_DAYS} days at a time.` };
  const days = (await wfhDays(start, end)).length;
  if (days === 0) return { error: "Those dates have no working days." };

  const [leave, overlap] = await Promise.all([
    prisma.leaveRequest.findFirst({ where: { employeeId: employee.id, status: { in: ["PENDING", "APPROVED"] }, startDate: { lte: end }, endDate: { gte: start } }, select: { startDate: true, endDate: true } }),
    prisma.wfhRequest.findFirst({ where: { employeeId: employee.id, status: { in: ["PENDING", "APPROVED"] }, startDate: { lte: end }, endDate: { gte: start } }, select: { startDate: true, endDate: true } }),
  ]);
  if (leave) return { error: `${onBehalf ? "They have" : "You have"} leave ${shortRange(leave.startDate, leave.endDate)} in those dates.` };
  if (overlap) return { error: `${onBehalf ? "They already have" : "You already have"} a work-from-home request for ${shortRange(overlap.startDate, overlap.endDate)}.` };

  const approvedNow = onBehalf || employee.user.role === "ADMIN";
  const created = await prisma.wfhRequest.create({
    data: { employeeId: employee.id, startDate: start, endDate: end, days, reason, ...(approvedNow ? { status: "APPROVED", decidedById: session.employeeId, decidedAt: new Date() } : {}) },
  });

  const who = `${employee.firstName} ${employee.lastName}`;
  const label = `${shortRange(start, end)} (${days} ${days === 1 ? "day" : "days"})`;
  if (approvedNow) {
    if (onBehalf) {
      await notify([employee.id], { type: "WFH_APPROVED", title: `Work from home recorded for you, ${label}`, body: reason, link: "/wfh" }, session.employeeId);
      await record(session, "ATTENDANCE", `Recorded work from home for ${who}, ${label}`);
    }
    await tellPlanners({ ...created, employee }, session.employeeId);
  } else {
    await notify(await approverIds(employee.managerId), { type: "WFH_REQUESTED", title: `${who} asked to work from home`, body: `${label}. ${reason}`, link: "/wfh" }, session.employeeId);
  }
  revalidatePath("/wfh");
  return { ok: true };
}

export async function decideWfh(requestId: string, decision: "APPROVED" | "REJECTED", _state: WfhState, formData: FormData): Promise<WfhState> {
  const session = await verifySession();
  const request = await prisma.wfhRequest.findUnique({ where: { id: requestId }, include: { employee: { select: { firstName: true, lastName: true, managerId: true } } } });
  if (!request) return { error: "That request no longer exists." };
  if (request.status !== "PENDING") return { error: "This request has already been decided." };
  if (!canDecide(session, request)) return { error: "You can't decide this request." };
  const comments = String(formData.get("comments") ?? "").trim().slice(0, 300) || null;

  // Claimed in one step, so two people deciding at once can't both win.
  const claimed = await prisma.wfhRequest.updateMany({ where: { id: requestId, status: "PENDING" }, data: { status: decision, decidedById: session.employeeId, decidedAt: new Date(), comments } });
  if (claimed.count === 0) return { error: "This request has already been decided." };

  const label = shortRange(request.startDate, request.endDate);
  await notify([request.employeeId], {
    type: decision === "APPROVED" ? "WFH_APPROVED" : "WFH_REJECTED",
    title: `Your work from home ${label} was ${decision === "APPROVED" ? "approved" : "declined"}`,
    body: comments ?? undefined,
    link: "/wfh",
  }, session.employeeId);
  if (decision === "APPROVED") await tellPlanners(request, session.employeeId);
  revalidatePath("/wfh");
  return { ok: true };
}

/** The person withdraws a request, or HR, an admin or their manager calls off an approved day. */
export async function cancelWfh(requestId: string, _state: WfhState): Promise<WfhState> {
  const session = await verifySession();
  const request = await prisma.wfhRequest.findUnique({ where: { id: requestId }, include: { employee: { select: { firstName: true, lastName: true, managerId: true } } } });
  if (!request) return { error: "That request no longer exists." };
  if (request.status !== "PENDING" && request.status !== "APPROVED") return { error: "This request is already closed." };
  const mine = request.employeeId === session.employeeId;
  const manages = session.role === "ADMIN" || session.role === "HR" || request.employee.managerId === session.employeeId;
  if (!mine && !manages) return { error: "You can't cancel this request." };
  // Days that have passed are history; only a request still ahead (or running) can be called off.
  if (request.endDate < dateOnly()) return { error: "Those days have already passed." };

  await prisma.wfhRequest.update({ where: { id: requestId }, data: { status: "CANCELLED", ...(mine ? {} : { decidedById: session.employeeId, decidedAt: new Date() }) } });
  if (!mine) await notify([request.employeeId], { type: "WFH_REJECTED", title: `Your work from home ${shortRange(request.startDate, request.endDate)} was called off`, link: "/wfh" }, session.employeeId);
  revalidatePath("/wfh");
  return { ok: true };
}
