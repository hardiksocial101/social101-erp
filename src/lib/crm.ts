import "server-only";

import { isLeadsRole } from "@/lib/modules";
import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/session";

/** Leads are for admins and BD executives, and for nobody else. */
export function canUseLeads(who: Pick<SessionPayload, "role">) {
  return isLeadsRole(who.role);
}

/** What lead lists count, leaving out folded-away repeats. Only call it after canUseLeads. */
export const leadScope = { duplicateOfId: null } as const;

export async function workableLead(who: Pick<SessionPayload, "role">, leadId: string) {
  return canUseLeads(who) ? prisma.lead.findUnique({ where: { id: leadId } }) : null;
}
