import "server-only";

import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/session";

type Who = Pick<SessionPayload, "role" | "employeeId">;

/** Admins, managers and the sales team see every lead. Anyone else sees only those given to them. */
export async function seesAllLeads(who: Who) {
  if (who.role === "ADMIN" || who.role === "MANAGER") return true;
  return (await prisma.employee.findUnique({ where: { id: who.employeeId }, select: { jobRole: true } }))?.jobRole === "SALES";
}

/** The filter that limits a query to what this person may see, leaving out folded-away repeats. */
export async function leadScope(who: Who) {
  return { duplicateOfId: null, ...(!(await seesAllLeads(who)) && { ownerId: who.employeeId }) };
}

export async function workableLead(who: Who, leadId: string) {
  const lead = await prisma.lead.findUnique({ where: { id: leadId } });
  return lead && (lead.ownerId === who.employeeId || (await seesAllLeads(who))) ? lead : null;
}
