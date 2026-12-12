import "server-only";

import { prisma } from "@/lib/prisma";

// Every client has a chat channel of its own. Its team (team leader, account manager and everyone
// allocated) is in it automatically and leaves it when they leave the team. An admin can add anyone
// else; those people stay until an admin removes them. Admins are put in when the channel is made.

const slug = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50) || "client";

/** Creates the client's channel if it has none, and brings its members in line with the team. */
export async function syncClientChannel(clientId: string) {
  const client = await prisma.client.findUnique({
    where: { id: clientId },
    select: { id: true, name: true, status: true, teamLeaderId: true, accountManagerId: true, allocations: { select: { employeeId: true } }, channel: { select: { id: true, name: true } } },
  });
  if (!client) return;
  if (client.status === "CHURNED" && !client.channel) return; // not worth opening for a client who has gone

  const wanted = [client.teamLeaderId, client.accountManagerId, ...client.allocations.map((a) => a.employeeId)].filter((id): id is string => Boolean(id));
  const team = new Set((await prisma.employee.findMany({ where: { id: { in: wanted }, status: { not: "EXITED" } }, select: { id: true } })).map((e) => e.id));

  let channelId = client.channel?.id;
  if (!channelId) {
    const admins = await prisma.employee.findMany({ where: { status: { not: "EXITED" }, user: { role: "ADMIN" } }, select: { id: true } });
    const created = await prisma.channel.create({
      data: {
        kind: "PRIVATE",
        name: slug(client.name),
        topic: `${client.name} team`,
        uniqueKey: `client:${client.id}`,
        clientId: client.id,
        members: { create: [...new Set([...team, ...admins.map((a) => a.id)])].map((employeeId) => ({ employeeId, byTeam: team.has(employeeId) })) },
      },
    });
    channelId = created.id;
    return;
  }
  if (client.channel && client.channel.name !== slug(client.name)) await prisma.channel.update({ where: { id: channelId }, data: { name: slug(client.name), topic: `${client.name} team` } });

  const members = await prisma.channelMember.findMany({ where: { channelId }, select: { employeeId: true, byTeam: true } });
  const have = new Set(members.map((m) => m.employeeId));
  const missing = [...team].filter((id) => !have.has(id));
  if (missing.length) await prisma.channelMember.createMany({ data: missing.map((employeeId) => ({ channelId: channelId!, employeeId, byTeam: true })) });
  // Someone an admin added who is now on the team becomes a team member; they leave with the team from then on.
  const promote = members.filter((m) => !m.byTeam && team.has(m.employeeId)).map((m) => m.employeeId);
  if (promote.length) await prisma.channelMember.updateMany({ where: { channelId, employeeId: { in: promote } }, data: { byTeam: true } });
  // People who left the team, or the company, drop out. Those an admin added stay.
  const gone = members.filter((m) => m.byTeam && !team.has(m.employeeId)).map((m) => m.employeeId);
  if (gone.length) await prisma.channelMember.deleteMany({ where: { channelId, employeeId: { in: gone }, byTeam: true } });
  // An exited person who was added by hand goes too.
  const exited = await prisma.employee.findMany({ where: { id: { in: members.map((m) => m.employeeId) }, status: "EXITED" }, select: { id: true } });
  if (exited.length) await prisma.channelMember.deleteMany({ where: { channelId, employeeId: { in: exited.map((e) => e.id) } } });
}

let lastSweep = 0;

/** Every client gets a channel and keeps it in step with its team. Runs as people use the app, at most every ten minutes. */
export async function sweepClientChannels() {
  if (Date.now() - lastSweep < 10 * 60_000) return;
  lastSweep = Date.now();
  const clients = await prisma.client.findMany({ select: { id: true } });
  for (const c of clients) await syncClientChannel(c.id);
}
