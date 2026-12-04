import "server-only";

import { isFinanceRole } from "@/lib/modules";
import { canManageClients } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/session";

/** How this person relates to one client, and what that lets them do. */
export async function clientAccess(session: SessionPayload, clientId: string) {
  const client = await prisma.client.findUnique({ where: { id: clientId }, include: { allocations: true, services: true } });
  if (!client) return null;
  const roles = client.allocations.filter((a) => a.employeeId === session.employeeId).map((a) => a.jobRole);
  const manager = canManageClients(session.role);
  const leader = client.teamLeaderId === session.employeeId || client.accountManagerId === session.employeeId;
  const onTeam = leader || roles.length > 0;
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
    /** See or change saved logins. Deliberately narrower than "manager". */
    canUseLogins: session.role === "ADMIN" || onTeam,
    canEditLogins: session.role === "ADMIN" || leader || roles.includes("BRAND_STRATEGIST"),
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
