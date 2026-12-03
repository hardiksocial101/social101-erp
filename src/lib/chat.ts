import "server-only";

import { currentAccount } from "@/lib/account";
import type { ChatChannel, ChatMessageView } from "@/lib/chat-types";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";

/** For API routes, which answer 401 instead of redirecting. */
export async function apiAccount() {
  const session = await getSession();
  return session?.userId ? currentAccount(session.userId) : null;
}

/** The channel if this person may read and write it: public ones for everyone, others only for members. */
export async function accessibleChannel(employeeId: string, channelId: string) {
  const channel = await prisma.channel.findUnique({
    where: { id: channelId },
    include: { members: { include: { employee: { select: { id: true, firstName: true, lastName: true } } } } },
  });
  if (!channel) return null;
  const isMember = channel.members.some((m) => m.employeeId === employeeId);
  return channel.kind === "PUBLIC" || isMember ? { ...channel, isMember } : null;
}

export function channelTitle(
  channel: { kind: string; name: string | null; members: { employeeId: string; employee: { firstName: string; lastName: string } }[] },
  me: string
) {
  if (channel.kind !== "DIRECT") return channel.name ?? "channel";
  const other = channel.members.find((m) => m.employeeId !== me)?.employee;
  return other ? `${other.firstName} ${other.lastName}` : "Direct message";
}

export async function joinChannel(channelId: string, employeeId: string) {
  await prisma.channelMember.upsert({
    where: { channelId_employeeId: { channelId, employeeId } },
    update: {},
    create: { channelId, employeeId },
  });
}

/** Everyone gets #general, created the first time anyone opens chat. */
export async function ensureGeneral(employeeId: string) {
  const general = await prisma.channel.upsert({
    where: { uniqueKey: "name:general" },
    update: {},
    create: { kind: "PUBLIC", name: "general", topic: "Everyone at Social101", uniqueKey: "name:general" },
  });
  await joinChannel(general.id, employeeId);
}

export async function chatOverview(employeeId: string): Promise<ChatChannel[]> {
  const channels = await prisma.channel.findMany({
    where: { OR: [{ kind: "PUBLIC" }, { members: { some: { employeeId } } }] },
    include: { members: { include: { employee: { select: { firstName: true, lastName: true } } } } },
    orderBy: { lastMessageAt: "desc" },
  });

  return Promise.all(
    channels.map(async (c) => {
      const mine = c.members.find((m) => m.employeeId === employeeId);
      const unread = mine
        ? await prisma.chatMessage.count({
            where: { channelId: c.id, createdAt: { gt: mine.lastReadAt }, authorId: { not: employeeId }, deletedAt: null },
          })
        : 0;
      return { id: c.id, kind: c.kind as ChatChannel["kind"], name: channelTitle(c, employeeId), unread };
    })
  );
}

/** The latest 100 messages, or everything that changed since `since` (new and deleted alike). */
export async function channelMessages(channelId: string, since?: Date): Promise<ChatMessageView[]> {
  const rows = await prisma.chatMessage.findMany({
    where: { channelId, ...(since && { updatedAt: { gte: since } }) },
    include: { author: { select: { firstName: true, lastName: true } } },
    orderBy: since ? { updatedAt: "asc" } : { createdAt: "desc" },
    take: since ? 200 : 100,
  });
  if (!since) rows.reverse();
  return rows.map(toView);
}

export function toView(m: {
  id: string;
  authorId: string;
  body: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  author: { firstName: string; lastName: string };
}): ChatMessageView {
  return {
    id: m.id,
    authorId: m.authorId,
    authorName: `${m.author.firstName} ${m.author.lastName}`,
    body: m.deletedAt ? "" : m.body,
    deleted: Boolean(m.deletedAt),
    createdAt: m.createdAt.toISOString(),
    updatedAt: m.updatedAt.toISOString(),
  };
}
