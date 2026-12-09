import "server-only";

import { after } from "next/server";
import { appLink, mailConfigured, sendMail } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

type Notice = { type: string; title: string; body?: string; link: string };

/** Adds an in-app notification for each of these people, leaving out whoever caused it. */
export async function notify(
  employeeIds: (string | null | undefined)[],
  notification: Notice,
  exceptEmployeeId?: string,
  options: { email?: boolean } = {}
) {
  const ids = [...new Set(employeeIds.filter((id): id is string => Boolean(id) && id !== exceptEmployeeId))];
  if (ids.length === 0) return;
  const employees = await prisma.employee.findMany({
    where: { id: { in: ids }, status: { not: "EXITED" } },
    select: { userId: true, emailNotify: true, user: { select: { email: true } } },
  });
  if (employees.length === 0) return;
  await prisma.notification.createMany({
    data: employees.map(({ userId }) => ({
      userId,
      type: notification.type,
      title: notification.title.slice(0, 190),
      body: notification.body?.slice(0, 500),
      link: notification.link,
    })),
  });
  if (options.email !== false) {
    await queueEmail(employees.filter((e) => e.emailNotify).map((e) => e.user.email), notification);
  }
}

/** Sends the email copy after the page has responded, so a slow mail server never slows the app. */
async function queueEmail(addresses: string[], n: Notice) {
  if (addresses.length === 0 || !mailConfigured() || !(await getSettings()).emailNotifications) return;
  const link = appLink(n.link);
  const text = [n.title, n.body, link && `Open: ${link}`, "You can turn these emails off under My account."].filter(Boolean).join("\n\n");
  after(async () => {
    for (const to of addresses) {
      try {
        await sendMail({ to, subject: n.title, text });
      } catch (error) {
        console.error("Email not sent:", error instanceof Error ? error.message : error);
      }
    }
  });
}

/** Who signs off a client's work: its team leader and account manager, or the admins if neither is set. */
export async function contentSignOffIds(client: { accountManagerId: string | null; teamLeaderId: string | null }) {
  const named = [client.teamLeaderId, client.accountManagerId].filter((id): id is string => Boolean(id));
  if (named.length) return named;
  const managers = await prisma.employee.findMany({
    where: { user: { role: "ADMIN" } },
    select: { id: true },
  });
  return managers.map((m) => m.id);
}

/**
 * A chat message for people in a direct message or private channel. There is one unread
 * notification per conversation: more messages update it ("3 new messages from Asha") rather than
 * piling up, and each one still shows as a fresh on-screen alert.
 */
export async function notifyChat(channelId: string, toEmployeeIds: string[], from: string, where: string, body: string) {
  const link = `/chat/${channelId}`;
  const people = await prisma.employee.findMany({ where: { id: { in: toEmployeeIds }, status: { not: "EXITED" } }, select: { userId: true } });
  for (const { userId } of people) {
    const open = await prisma.notification.findFirst({ where: { userId, type: "CHAT", link, read: false } });
    const count = open ? (Number(open.title.match(/^(\d+) new messages/)?.[1]) || 1) + 1 : 1;
    const title = count > 1 ? `${count} new messages ${where === "a direct message" ? `from ${from}` : `in ${where}`}` : where === "a direct message" ? `New message from ${from}` : `${from} in ${where}`;
    const data = { title: title.slice(0, 190), body: body.slice(0, 200), createdAt: new Date() };
    if (open) await prisma.notification.update({ where: { id: open.id }, data });
    else await prisma.notification.create({ data: { userId, type: "CHAT", link, ...data } });
  }
}
