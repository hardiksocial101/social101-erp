import "server-only";

import { seesAllClients } from "@/lib/client-scope";
import { isFinanceRole } from "@/lib/modules";
import { canManageClients } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/session";

/**
 * How this person relates to one client, and what that lets them do. Null means they may not open
 * the client at all: only its team and admins can. Billing screens pass `billing`, which also lets
 * accountants in.
 */
export async function clientAccess(session: SessionPayload, clientId: string, { billing = false } = {}) {
  const client = await prisma.client.findUnique({ where: { id: clientId }, include: { allocations: true, services: true } });
  if (!client) return null;
  const roles = client.allocations.filter((a) => a.employeeId === session.employeeId).map((a) => a.jobRole);
  const leader = client.teamLeaderId === session.employeeId || client.accountManagerId === session.employeeId;
  const onTeam = leader || roles.length > 0;
  if (!onTeam && !seesAllClients(session) && !(billing && isFinanceRole(session.role))) return null;
  // A manager's wider powers apply to the clients they are on.
  const manager = canManageClients(session.role) && (onTeam || seesAllClients(session));
  const logins = session.role === "ADMIN" || roles.includes("BRAND_STRATEGIST");
  return {
    client,
    roles,
    manager,
    leader,
    onTeam,
    /** Onboarding details, services, team and deliverable targets. */
    canSetUp: manager || leader,
    /** Raise requests and shoots, write reports, record progress. */
    canWork: manager || onTeam,
    /** Approve creatives and reports before they go out. */
    canReview: manager || leader,
    /** Saved logins are for the client's brand strategist and admins, and nobody else. */
    canUseLogins: logins,
    canEditLogins: logins,
    canSeeBilling: isFinanceRole(session.role),
  };
}

export async function myJobRole(employeeId: string) {
  return (await prisma.employee.findUnique({ where: { id: employeeId }, select: { jobRole: true } }))?.jobRole ?? null;
}

/** The production head (or an admin) schedules shoots. */
export async function canRunProduction(session: SessionPayload) {
  return session.role === "ADMIN" || (await myJobRole(session.employeeId)) === "PRODUCTION_HEAD";
}

/** Shoot costs: whoever runs production, and accounts. */
export async function canHandleShootCosts(session: SessionPayload) {
  return isFinanceRole(session.role) || (await canRunProduction(session));
}

export async function productionHeadIds() {
  return (await prisma.employee.findMany({ where: { jobRole: "PRODUCTION_HEAD", status: { not: "EXITED" } }, select: { id: true } })).map((e) => e.id);
}
