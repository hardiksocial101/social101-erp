"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

export async function openNotification(id: string) {
  const session = await verifySession();
  const notification = await prisma.notification.findFirst({ where: { id, userId: session.userId } });
  if (!notification) redirect("/notifications");
  await prisma.notification.update({ where: { id }, data: { read: true } });
  // Only addresses inside this app are ever followed.
  redirect(notification.link?.startsWith("/") && !notification.link.startsWith("//") ? notification.link : "/notifications");
}

export async function markAllNotificationsRead() {
  const session = await verifySession();
  await prisma.notification.updateMany({ where: { userId: session.userId, read: false }, data: { read: true } });
  revalidatePath("/notifications");
}

/** Marks one of the caller's own notifications read, for the on-screen pop-up. */
export async function markNotificationRead(id: string) {
  const session = await verifySession();
  await prisma.notification.updateMany({ where: { id, userId: session.userId }, data: { read: true } });
}
