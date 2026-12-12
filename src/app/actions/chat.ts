"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireModule } from "@/lib/access";
import { accessibleChannel, joinChannel, messageInclude, toView } from "@/lib/chat";
import { MAX_CHAT_FILE_BYTES, MAX_MESSAGE_LENGTH, REACTIONS } from "@/lib/chat-types";
import { sniffDocumentType } from "@/lib/documents";
import { sniffImageType, sniffVideoType } from "@/lib/images";
import { notify, notifyChat } from "@/lib/notify";
import { prisma } from "@/lib/prisma";

export type ChatActionState = { error?: string } | undefined;

function chatFileType(bytes: Uint8Array, name: string) {
  return sniffImageType(bytes) ?? sniffVideoType(bytes) ?? sniffDocumentType(bytes, name);
}

/** A new message or thread reply, optionally with one file. */
export async function sendMessage(channelId: string, formData: FormData) {
  const session = await requireModule("chat");
  const body = String(formData.get("body") ?? "").trim();
  const upload = formData.get("file");
  const file = upload instanceof File && upload.size > 0 ? upload : null;
  if (!body && !file) return { error: "Write a message or attach a file." };
  if (body.length > MAX_MESSAGE_LENGTH) return { error: `Messages can be up to ${MAX_MESSAGE_LENGTH} characters.` };

  const channel = await accessibleChannel(session.employeeId, channelId);
  if (!channel) return { error: "You can't post in this conversation." };

  const parentId = String(formData.get("parentId") ?? "") || null;
  const parent = parentId ? await prisma.chatMessage.findFirst({ where: { id: parentId, channelId, parentId: null } }) : null;
  if (parentId && !parent) return { error: "That thread is no longer available." };

  let attachment: { fileName: string; mimeType: string; size: number; data: Uint8Array<ArrayBuffer> } | null = null;
  if (file) {
    if (file.size > MAX_CHAT_FILE_BYTES) return { error: "Files must be 4 MB or smaller." };
    const data = new Uint8Array(await file.arrayBuffer());
    const mimeType = chatFileType(data, file.name);
    if (!mimeType) return { error: "Attach an image, PDF, Word, Excel or PowerPoint file." };
    attachment = { fileName: file.name.slice(0, 150), mimeType, size: data.byteLength, data };
  }

  if (!channel.isMember) await joinChannel(channelId, session.employeeId);
  const message = await prisma.chatMessage.create({
    data: { channelId, authorId: session.employeeId, body, parentId, ...(attachment && { files: { create: attachment } }) },
    include: messageInclude,
  });
  await prisma.$transaction([
    prisma.channel.update({ where: { id: channelId }, data: { lastMessageAt: message.createdAt } }),
    prisma.channelMember.update({
      where: { channelId_employeeId: { channelId, employeeId: session.employeeId } },
      data: { lastReadAt: message.createdAt, typingAt: null },
    }),
  ]);
  await announce(channel, session, body, parent);
  return { message: toView(message) };
}

type Channel = NonNullable<Awaited<ReturnType<typeof accessibleChannel>>>;

/** Notifies people who were @mentioned, and those already in a thread that got a reply. */
async function announce(
  channel: Channel,
  session: { employeeId: string; name: string },
  body: string,
  parent: { id: string; authorId: string } | null
) {
  const link = `/chat/${channel.id}`;
  const where = channel.kind === "DIRECT" ? "a direct message" : `#${channel.name}`;
  const mentioned: string[] = [];
  if (body.includes("@")) {
    const people = await prisma.employee.findMany({
      where: { status: { not: "EXITED" }, ...(channel.kind !== "PUBLIC" && { id: { in: channel.members.map((m) => m.employeeId) } }) },
      select: { id: true, firstName: true, lastName: true },
    });
    const lower = body.toLowerCase();
    const everyone = /(^|\s)@(channel|here)\b/.test(lower);
    for (const p of people) {
      const inChannel = channel.members.some((m) => m.employeeId === p.id);
      if (lower.includes(`@${p.firstName} ${p.lastName}`.toLowerCase()) || (everyone && inChannel)) mentioned.push(p.id);
    }
    await notify(mentioned, { type: "MENTION", title: `${session.name} mentioned you in ${where}`, body, link }, session.employeeId);
  }
  let threaded: string[] = [];
  if (parent) {
    const replies = await prisma.chatMessage.findMany({ where: { parentId: parent.id }, select: { authorId: true } });
    const inThread = [parent.authorId, ...replies.map((r) => r.authorId)].filter((id) => !mentioned.includes(id));
    threaded = inThread;
    await notify(inThread, { type: "THREAD_REPLY", title: `${session.name} replied in a thread in ${where}`, body, link }, session.employeeId);
  }
  // Messages in a direct message or private channel alert the other people there. The ones just
  // notified above (mentions) already have an alert.
  if (channel.kind !== "PUBLIC") {
    const others = channel.members.map((m) => m.employeeId).filter((id) => id !== session.employeeId && !mentioned.includes(id) && !threaded.includes(id));
    await notifyChat(channel.id, others, session.name, where, body);
  }
}

async function readableMessage(employeeId: string, messageId: string) {
  const message = await prisma.chatMessage.findUnique({ where: { id: messageId } });
  if (!message || message.deletedAt || !(await accessibleChannel(employeeId, message.channelId))) return null;
  return message;
}

/** The message as it is now, so the sender sees their change without waiting for the next poll. */
async function fresh(messageId: string) {
  return toView(await prisma.chatMessage.findUniqueOrThrow({ where: { id: messageId }, include: messageInclude }));
}

export async function editMessage(messageId: string, text: string) {
  const session = await requireModule("chat");
  const body = String(text).trim();
  if (!body) return { error: "A message can't be empty. Delete it instead." };
  if (body.length > MAX_MESSAGE_LENGTH) return { error: `Messages can be up to ${MAX_MESSAGE_LENGTH} characters.` };
  const message = await readableMessage(session.employeeId, messageId);
  if (!message || message.system || message.authorId !== session.employeeId) return { error: "You can only edit your own messages." };
  await prisma.chatMessage.update({ where: { id: messageId }, data: { body, editedAt: new Date() } });
  return { message: await fresh(messageId) };
}

export async function toggleReaction(messageId: string, emoji: string) {
  const session = await requireModule("chat");
  if (!(REACTIONS as readonly string[]).includes(emoji)) return { error: "Unknown reaction." };
  const message = await readableMessage(session.employeeId, messageId);
  if (!message) return { error: "Message not found." };
  const key = { messageId, employeeId: session.employeeId, emoji };
  const removed = await prisma.chatReaction.deleteMany({ where: key });
  if (removed.count === 0) await prisma.chatReaction.upsert({ where: { messageId_employeeId_emoji: key }, update: {}, create: key });
  // Touching the message lets everyone else's next poll pick the change up.
  await prisma.chatMessage.update({ where: { id: messageId }, data: { updatedAt: new Date() } });
  return { message: await fresh(messageId) };
}

export async function togglePin(messageId: string) {
  const session = await requireModule("chat");
  const message = await readableMessage(session.employeeId, messageId);
  if (!message) return { error: "Message not found." };
  await prisma.chatMessage.update({ where: { id: messageId }, data: { pinnedAt: message.pinnedAt ? null : new Date() } });
  return { message: await fresh(messageId) };
}

export async function setTyping(channelId: string) {
  const session = await requireModule("chat");
  // Only the caller's own membership row can change.
  await prisma.channelMember.updateMany({ where: { channelId, employeeId: session.employeeId }, data: { typingAt: new Date() } });
}

export async function markRead(channelId: string) {
  const session = await requireModule("chat");
  // Only touches the caller's own membership, so no further check is needed.
  await prisma.channelMember.updateMany({
    where: { channelId, employeeId: session.employeeId },
    data: { lastReadAt: new Date() },
  });
  // Reading the conversation also clears its chat alert.
  await prisma.notification.updateMany({ where: { userId: session.userId, type: "CHAT", link: `/chat/${channelId}`, read: false }, data: { read: true } });
}

export async function deleteMessage(messageId: string) {
  const session = await requireModule("chat");
  const message = await prisma.chatMessage.findUnique({ where: { id: messageId } });
  if (!message || !(await accessibleChannel(session.employeeId, message.channelId))) return { error: "Message not found." };
  if ((message.system || message.authorId !== session.employeeId) && session.role !== "ADMIN") return { error: "You can only delete your own messages." };
  await prisma.$transaction([
    prisma.chatFile.deleteMany({ where: { messageId } }),
    prisma.chatReaction.deleteMany({ where: { messageId } }),
    prisma.chatMessage.update({ where: { id: messageId }, data: { body: "", deletedAt: new Date(), pinnedAt: null } }),
  ]);
  return { message: await fresh(messageId) };
}

async function activeEmployeeIds(ids: string[]) {
  const rows = await prisma.employee.findMany({ where: { id: { in: ids }, status: { not: "EXITED" } }, select: { id: true } });
  return rows.map((r) => r.id);
}

export async function createChannel(_state: ChatActionState, formData: FormData): Promise<ChatActionState> {
  const session = await requireModule("chat");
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
  const session = await requireModule("chat");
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
  const session = await requireModule("chat");
  const channel = await accessibleChannel(session.employeeId, channelId);
  if (!channel || channel.kind !== "PRIVATE") return;
  // A client's channel follows its team; only an admin adds anyone else.
  if (channel.clientId && session.role !== "ADMIN") return;
  for (const employeeId of await activeEmployeeIds(formData.getAll("memberIds").map(String))) {
    await joinChannel(channelId, employeeId);
  }
  revalidatePath(`/chat/${channelId}`);
}

/** An admin takes out someone they added to a client's channel. Team members come and go with the team. */
export async function removeFromClientChannel(channelId: string, employeeId: string) {
  const session = await requireModule("chat");
  if (session.role !== "ADMIN") return;
  const channel = await accessibleChannel(session.employeeId, channelId);
  if (!channel?.clientId) return;
  await prisma.channelMember.deleteMany({ where: { channelId, employeeId, byTeam: false } });
  revalidatePath(`/chat/${channelId}`);
}

export async function leaveChannel(channelId: string) {
  const session = await requireModule("chat");
  const channel = await accessibleChannel(session.employeeId, channelId);
  if (!channel || channel.kind === "DIRECT" || channel.uniqueKey === "name:general") return;
  if (channel.clientId && session.role !== "ADMIN") return; // the team's channel: they leave it by leaving the team
  await prisma.channelMember.deleteMany({ where: { channelId, employeeId: session.employeeId } });
  revalidatePath("/chat", "layout");
  redirect("/chat");
}

export async function createPoll(channelId: string, formData: FormData) {
  const session = await requireModule("chat");
  const channel = await accessibleChannel(session.employeeId, channelId);
  if (!channel) return { error: "You can't post in this conversation." };
  const question = String(formData.get("question") ?? "").trim().slice(0, 180);
  const options = String(formData.get("options") ?? "").split("\n").map((o) => o.trim().slice(0, 120)).filter(Boolean);
  if (!question) return { error: "Ask a question." };
  if (options.length < 2 || options.length > 10) return { error: "Give between 2 and 10 choices, one per line." };
  if (!channel.isMember) await joinChannel(channelId, session.employeeId);
  const message = await prisma.chatMessage.create({
    data: { channelId, authorId: session.employeeId, body: `Poll: ${question}`, poll: { create: { question, options: JSON.stringify(options), multiple: formData.get("multiple") === "on" } } },
    include: messageInclude,
  });
  await prisma.channel.update({ where: { id: channelId }, data: { lastMessageAt: message.createdAt } });
  return { message: toView(message) };
}

export async function votePoll(messageId: string, option: number) {
  const session = await requireModule("chat");
  const message = await readableMessage(session.employeeId, messageId);
  const poll = message && (await prisma.chatPoll.findUnique({ where: { messageId } }));
  if (!poll || poll.closedAt) return { error: "This poll is closed." };
  if (!Number.isInteger(option) || option < 0 || option >= (JSON.parse(poll.options) as string[]).length) return { error: "Unknown choice." };
  const key = { pollId: poll.id, employeeId: session.employeeId, option };
  const removed = await prisma.pollVote.deleteMany({ where: key });
  if (removed.count === 0) {
    if (!poll.multiple) await prisma.pollVote.deleteMany({ where: { pollId: poll.id, employeeId: session.employeeId } });
    await prisma.pollVote.upsert({ where: { pollId_employeeId_option: key }, update: {}, create: key });
  }
  await prisma.chatMessage.update({ where: { id: messageId }, data: { updatedAt: new Date() } });
  return { message: await fresh(messageId) };
}

export async function closePoll(messageId: string) {
  const session = await requireModule("chat");
  const message = await readableMessage(session.employeeId, messageId);
  if (!message || (message.authorId !== session.employeeId && session.role !== "ADMIN")) return { error: "Only the person who asked can close it." };
  await prisma.chatPoll.updateMany({ where: { messageId }, data: { closedAt: new Date() } });
  await prisma.chatMessage.update({ where: { id: messageId }, data: { updatedAt: new Date() } });
  return { message: await fresh(messageId) };
}
