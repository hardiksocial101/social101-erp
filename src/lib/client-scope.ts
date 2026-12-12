import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/session";

// Client records belong to the client's team: its team leader, account manager and allocated people.
// Admins and managers see every client: managers run the allocation and the projects. Money (retainers,
// billing, ledgers) is a separate rule in modules.ts and stays with admins and accountants. These are the filters that every list and record lookup goes through;
// combine them with other conditions as `AND: [scope]`, so neither overwrites the other.
//
// Someone outside a client's team still sees a piece of that client's work that is expressly theirs:
// a task, post, request or shoot given to them or raised by them.

type Who = Pick<SessionPayload, "role" | "employeeId">;

export const seesAllClients = (who: Who) => who.role === "ADMIN" || who.role === "MANAGER";

const onTeam = (me: string): Prisma.ClientWhereInput => ({ OR: [{ teamLeaderId: me }, { accountManagerId: me }, { allocations: { some: { employeeId: me } } }] });

export const clientScope = (who: Who): Prisma.ClientWhereInput => (seesAllClients(who) ? {} : onTeam(who.employeeId));

export async function isOnClient(who: Who, clientId: string) {
  return (await prisma.client.count({ where: { id: clientId, AND: [clientScope(who)] } })) > 0;
}

/** The ids of this person's clients, or null when they may see them all. */
export async function myClientIds(who: Who) {
  if (seesAllClients(who)) return null;
  return new Set((await prisma.client.findMany({ where: onTeam(who.employeeId), select: { id: true } })).map((c) => c.id));
}

export function projectScope(who: Who): Prisma.ProjectWhereInput {
  const me = who.employeeId;
  return seesAllClients(who) ? {} : { OR: [{ client: onTeam(me) }, { ownerId: me }, { members: { some: { employeeId: me } } }] };
}

export function taskScope(who: Who): Prisma.TaskWhereInput {
  const me = who.employeeId;
  return seesAllClients(who) ? {} : { OR: [{ project: projectScope(who) }, { assignees: { some: { employeeId: me } } }, { createdById: me }] };
}

export function postScope(who: Who): Prisma.SocialPostWhereInput {
  const me = who.employeeId;
  return seesAllClients(who) ? {} : { OR: [{ client: onTeam(me) }, { assigneeId: me }, { createdById: me }] };
}

export function requestScope(who: Who): Prisma.WorkRequestWhereInput {
  const me = who.employeeId;
  return seesAllClients(who) ? {} : { OR: [{ client: onTeam(me) }, { assigneeId: me }, { requestedById: me }] };
}

export function reportScope(who: Who): Prisma.ClientReportWhereInput {
  return seesAllClients(who) ? {} : { OR: [{ client: onTeam(who.employeeId) }, { createdById: who.employeeId }] };
}

export function ideaScope(who: Who): Prisma.IdeaWhereInput {
  return seesAllClients(who) ? {} : { OR: [{ clientId: null }, { client: onTeam(who.employeeId) }, { authorId: who.employeeId }] };
}

/** `runsProduction`: the production head dates every client's shoots, so sees them all. */
export function shootScope(who: Who, runsProduction: boolean): Prisma.ShootWhereInput {
  const me = who.employeeId;
  return seesAllClients(who) || runsProduction ? {} : { OR: [{ client: onTeam(me) }, { crew: { some: { employeeId: me } } }, { requestedById: me }] };
}
