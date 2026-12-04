import "server-only";

import { currentAccount } from "@/lib/account";
import type { ChatChannel, ChatFeed, ChatMessageView } from "@/lib/chat-types";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";

const ONLINE_MS = 2 * 60 * 1000;
const TYPING_MS = 6 * 1000;

export const isOnline = (lastSeenAt: Date | null) => lastSeenAt !== null && Date.now() - lastSeenAt.getTime() < ONLINE_MS;

/** For API routes, which answer 401 instead of redirecting. */
export async function apiAccount() {
  const session = await getSession();
  return session?.userId ? currentAccount(session) : null;
}

/** The channel if this person may read and write it: public ones for everyone, others only for members. */
export async function accessibleChannel(employeeId: string, channelId: string) {
  const channel = await prisma.channel.findUnique({
    where: { id: channelId },
    include: { members: { include: { employee: { select: { id: true, firstName: true, lastName: true, lastSeenAt: true } } } } },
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
    include: { members: { include: { employee: { select: { firstName: true, lastName: true, lastSeenAt: true } } } } },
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
      const other = c.kind === "DIRECT" ? c.members.find((m) => m.employeeId !== employeeId) : undefined;
      return {
        id: c.id,
        kind: c.kind as ChatChannel["kind"],
        name: channelTitle(c, employeeId),
        unread,
        online: other ? isOnline(other.employee.lastSeenAt) : false,
      };
    })
  );
}

const person = { select: { firstName: true, lastName: true } };

export const messageInclude = {
  author: person,
  // File contents are never loaded with messages; each is fetched on its own.
  files: { select: { id: true, fileName: true, mimeType: true, size: true } },
  reactions: { include: { employee: person } },
  poll: { include: { votes: { include: { employee: person } } } },
} as const;

type Row = {
  id: string;
  parentId: string | null;
  system: boolean;
  authorId: string;
  body: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  editedAt: Date | null;
  pinnedAt: Date | null;
  author: { firstName: string; lastName: string };
  files: { id: string; fileName: string; mimeType: string; size: number }[];
  reactions: { emoji: string; employeeId: string; employee: { firstName: string; lastName: string } }[];
  poll: { question: string; options: string; multiple: boolean; closedAt: Date | null; votes: { option: number; employeeId: string; employee: { firstName: string } }[] } | null;
};

export function toView(m: Row): ChatMessageView {
  const deleted = Boolean(m.deletedAt);
  const grouped = new Map<string, { emoji: string; employeeIds: string[]; names: string[] }>();
  for (const r of deleted ? [] : m.reactions) {
    const entry = grouped.get(r.emoji) ?? { emoji: r.emoji, employeeIds: [], names: [] };
    entry.employeeIds.push(r.employeeId);
    entry.names.push(r.employee.firstName);
    grouped.set(r.emoji, entry);
  }
  return {
    id: m.id,
    parentId: m.parentId,
    // Messages the app posts belong to nobody, so no one is offered an edit button on them.
    authorId: m.system ? "system" : m.authorId,
    authorName: m.system ? "Social101" : `${m.author.firstName} ${m.author.lastName}`,
    body: deleted ? "" : m.body,
    deleted,
    edited: !deleted && Boolean(m.editedAt),
    pinned: !deleted && Boolean(m.pinnedAt),
    createdAt: m.createdAt.toISOString(),
    updatedAt: m.updatedAt.toISOString(),
    files: deleted ? [] : m.files.map((f) => ({ id: f.id, name: f.fileName, mimeType: f.mimeType, size: f.size })),
    reactions: [...grouped.values()],
    poll:
      deleted || !m.poll
        ? null
        : {
            question: m.poll.question,
            multiple: m.poll.multiple,
            closed: Boolean(m.poll.closedAt),
            options: (JSON.parse(m.poll.options) as string[]).map((text, i) => {
              const votes = m.poll!.votes.filter((v) => v.option === i);
              return { text, voters: votes.map((v) => v.employee.firstName), voterIds: votes.map((v) => v.employeeId) };
            }),
          },
  };
}

/** Recent messages with their threads and anything pinned, or everything that changed since `since`. */
export async function channelMessages(channelId: string, since?: Date): Promise<ChatMessageView[]> {
  if (since) {
    const changed = await prisma.chatMessage.findMany({
      where: { channelId, updatedAt: { gte: since } },
      include: messageInclude,
      orderBy: { updatedAt: "asc" },
      take: 200,
    });
    return changed.map(toView);
  }
  const recent = await prisma.chatMessage.findMany({
    where: { channelId, parentId: null },
    include: messageInclude,
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const pinned = await prisma.chatMessage.findMany({
    where: { channelId, pinnedAt: { not: null }, id: { notIn: recent.map((m) => m.id) } },
    include: messageInclude,
    take: 30,
  });
  const roots = [...recent, ...pinned].map((m) => m.parentId ?? m.id);
  const replies = await prisma.chatMessage.findMany({
    where: { channelId, parentId: { in: roots } },
    include: messageInclude,
  });
  const all = new Map([...recent, ...pinned, ...replies].map((m) => [m.id, m]));
  return [...all.values()].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).map(toView);
}

export async function channelPresence(channelId: string, me: string): Promise<Omit<ChatFeed, "messages">> {
  const [writing, online] = await Promise.all([
    prisma.channelMember.findMany({
      where: { channelId, employeeId: { not: me }, typingAt: { gt: new Date(Date.now() - TYPING_MS) } },
      include: { employee: { select: { firstName: true } } },
    }),
    prisma.employee.findMany({ where: { lastSeenAt: { gt: new Date(Date.now() - ONLINE_MS) } }, select: { id: true } }),
  ]);
  return { typing: writing.map((w) => w.employee.firstName), online: online.map((e) => e.id) };
}
