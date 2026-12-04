import "server-only";

import { financeIds } from "@/lib/finance";
import { isFinanceRole } from "@/lib/modules";
import { canManageClients } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/session";

export const STAFF_CATEGORIES = ["HR", "SALARY", "LEAVE", "IT", "WORKPLACE", "OTHER"] as const;
export const CLIENT_CATEGORIES = ["COMPLAINT", "REQUEST", "QUESTION", "BILLING"] as const;
export const AUDIENCE_LABEL: Record<string, string> = { HR: "HR", CEO: "CEO", STRATEGIST: "Strategist", TEAM_LEADER: "Team leader" };

/** A client's question about money. Only admins and accountants may read these. */
const MONEY_TICKET = { clientId: { not: null }, category: "BILLING" } as const;

/**
 * Which tickets someone may see. Admins (the CEO) see all; HR sees what is addressed to HR; client
 * tickets reach the strategist or team leader they were sent to, with the team leader seeing both.
 * A client's billing tickets go to admins and accountants instead.
 */
export function visibleTickets(session: SessionPayload) {
  if (session.role === "ADMIN") return {};
  const me = session.employeeId;
  const finance = isFinanceRole(session.role);
  return {
    OR: [
      { raisedById: me },
      ...(finance ? [MONEY_TICKET] : []),
      {
        ...(!finance && { NOT: MONEY_TICKET }),
        OR: [
          { assigneeId: me },
          ...(session.role === "HR" ? [{ audience: "HR" }] : []),
          { audience: { in: ["STRATEGIST", "TEAM_LEADER"] }, client: { OR: [{ teamLeaderId: me }, { accountManagerId: me }] } },
          { audience: "STRATEGIST", client: { allocations: { some: { employeeId: me, jobRole: "BRAND_STRATEGIST" } } } },
        ],
      },
    ],
  };
}

export async function findTicket(session: SessionPayload, id: string) {
  return prisma.ticket.findFirst({
    where: { AND: [{ id }, visibleTickets(session)] },
    include: { raisedBy: true, assignee: true, client: true, messages: { include: { author: true }, orderBy: { createdAt: "asc" } } },
  });
}

/** Everyone who should hear about a new ticket. */
export async function ticketHandlers(audience: string, clientId: string | null, category?: string) {
  if (clientId && category === "BILLING") return financeIds();
  if (audience === "CEO" || audience === "HR") {
    const people = await prisma.employee.findMany({ where: { user: { role: audience === "CEO" ? "ADMIN" : "HR" } }, select: { id: true } });
    return people.map((p) => p.id);
  }
  const client = clientId ? await prisma.client.findUnique({ where: { id: clientId }, include: { allocations: true } }) : null;
  if (!client) return [];
  const strategists = audience === "STRATEGIST" ? client.allocations.filter((a) => a.jobRole === "BRAND_STRATEGIST").map((a) => a.employeeId) : [];
  const named = [...strategists, client.teamLeaderId, client.accountManagerId].filter((x): x is string => Boolean(x));
  if (named.length) return [...new Set(named)];
  // Nobody allocated yet: it goes to the managers rather than nowhere.
  const managers = await prisma.employee.findMany({ where: { user: { role: { in: ["ADMIN", "MANAGER"] } } }, select: { id: true } });
  return managers.map((m) => m.id);
}

export const isHandler = (session: SessionPayload, ticket: { raisedById: string | null }) =>
  ticket.raisedById !== session.employeeId || canManageClients(session.role);
