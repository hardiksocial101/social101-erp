"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { accessibleChannel, joinChannel, toView } from "@/lib/chat";
import { MAX_MESSAGE_LENGTH } from "@/lib/chat-types";
import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

export type ChatActionState = { error?: string } | undefined;

export async function sendMessage(channelId: string, text: string) {
  const session = await verifySession();
  const body = String(text).trim();
  if (!body) return { error: "Write a message first." };
  if (body.length > MAX_MESSAGE_LENGTH) return { error: `Messages can be up to ${MAX_MESSAGE_LENGTH} characters.` };

  const channel = await accessibleChannel(session.employeeId, channelId);
  if (!channel) return { error: "You can't post in this conversation." };
  if (!channel.isMember) await joinChannel(channelId, session.employeeId);

  const message = await prisma.chatMessage.create({
    data: { channelId, authorId: session.employeeId, body },
    include: { author: { select: { firstName: true, lastName: true } } },
  });
  await prisma.$transaction([
    prisma.channel.update({ where: { id: channelId }, data: { lastMessageAt: message.createdAt } }),
    prisma.channelMember.update({
      where: { channelId_employeeId: { channelId, employeeId: session.employeeId } },
      data: { lastReadAt: message.createdAt },
    }),
  ]);
  return { message: toView(message) };
}

export async function markRead(channelId: string) {
  const session = await verifySession();
  // Only touches the caller's own membership, so no further check is needed.
  await prisma.channelMember.updateMany({
    where: { channelId, employeeId: session.employeeId },
    data: { lastReadAt: new Date() },
  });
}

export async function deleteMessage(messageId: string) {
  const session = await verifySession();
  const message = await prisma.chatMessage.findUnique({ where: { id: messageId } });
  if (!message || !(await accessibleChannel(session.employeeId, message.channelId))) return { error: "Message not found." };
  if (message.authorId !== session.employeeId && session.role !== "ADMIN") return { error: "You can only delete your own messages." };
  await prisma.chatMessage.update({ where: { id: messageId }, data: { body: "", deletedAt: new Date() } });
}

async function activeEmployeeIds(ids: string[]) {
  const rows = await prisma.employee.findMany({ where: { id: { in: ids }, status: { not: "EXITED" } }, select: { id: true } });
  return rows.map((r) => r.id);
}

export async function createChannel(_state: ChatActionState, formData: FormData): Promise<ChatActionState> {
  const session = await verifySession();
  const name = String(formData.get("name") ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
  if (!name) return { error: "Give the channel a name." };
  const topic = String(formData.get("topic") ?? "").trim().slice(0, 200);
  const isPrivate = formData.get("private") === "on";

  const uniqueKey = isPrivate ? null : `name:${name}`;
  if (uniqueKey && (await prisma.channel.findUnique({ where: { uniqueKey } }))) {
    return { error: "A channel with that name already exists." };
  }

  const invited = isPrivate ? await activeEmployeeIds(formData.getAll("memberIds").map(String)) : [];
  const members = [...new Set([session.employeeId, ...invited])];
  const channel = await prisma.channel.create({
    data: {
      kind: isPrivate ? "PRIVATE" : "PUBLIC",
      name,
      topic: topic || null,
      uniqueKey,
      members: { create: members.map((employeeId) => ({ employeeId })) },
    },
  });

  revalidatePath("/chat", "layout");
  redirect(`/chat/${channel.id}`);
}

export async function startDirect(otherId: string) {
  const session = await verifySession();
  if (otherId === session.employeeId || (await activeEmployeeIds([otherId])).length === 0) redirect("/chat");

  const pair = [session.employeeId, otherId].sort();
  const uniqueKey = `dm:${pair.join(":")}`;
  const channel = await prisma.channel.upsert({
    where: { uniqueKey },
    update: {},
    create: { kind: "DIRECT", uniqueKey, members: { create: pair.map((employeeId) => ({ employeeId })) } },
  });

  revalidatePath("/chat", "layout");
  redirect(`/chat/${channel.id}`);
}

export async function addMembers(channelId: string, formData: FormData) {
  const session = await verifySession();
  const channel = await accessibleChannel(session.employeeId, channelId);
  if (!channel || channel.kind !== "PRIVATE") return;
  for (const employeeId of await activeEmployeeIds(formData.getAll("memberIds").map(String))) {
    await joinChannel(channelId, employeeId);
  }
  revalidatePath(`/chat/${channelId}`);
}

export async function leaveChannel(channelId: string) {
  const session = await verifySession();
  const channel = await accessibleChannel(session.employeeId, channelId);
  if (!channel || channel.kind === "DIRECT" || channel.uniqueKey === "name:general") return;
  await prisma.channelMember.deleteMany({ where: { channelId, employeeId: session.employeeId } });
  revalidatePath("/chat", "layout");
  redirect("/chat");
}
