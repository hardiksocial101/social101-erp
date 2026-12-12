import { canOpen } from "@/lib/access";
import { apiAccount, chatOverview } from "@/lib/chat";
import { prisma } from "@/lib/prisma";
import { sendDailyNudges, sendEventAlerts } from "@/lib/alerts";
import { sweepClientChannels } from "@/lib/client-chat";
import { sweepPostTasks } from "@/lib/post-tasks";
import { fireDueReminders } from "@/lib/reminder-alerts";
import { sendBirthdayWishes } from "@/lib/birthdays";
import { sendVendorDueAlerts } from "@/lib/finance";
import { sendFollowUpAlerts } from "@/lib/leads";

const nudged = new Map<string, number>();

export async function GET(request: Request) {
  const account = await apiAccount();
  if (!account) return Response.json({ error: "Signed out" }, { status: 401 });
  const params = new URL(request.url).searchParams;

  // Tabs in the foreground poll quickly and count as "online"; tabs in the background poll slowly,
  // only so alerts still arrive, and don't.
  if (params.get("hidden") !== "1") {
    await prisma.employee.updateMany({
      where: { id: account.employeeId, OR: [{ lastSeenAt: null }, { lastSeenAt: { lt: new Date(Date.now() - 45_000) } }] },
      data: { lastSeenAt: new Date() },
    });
  }
  await fireDueReminders();
  await sendEventAlerts();
  await sweepPostTasks();
  await sweepClientChannels();
  if (Date.now() - (nudged.get(account.userId) ?? 0) > 60_000) {
    nudged.set(account.userId, Date.now());
    await sendDailyNudges(account);
  }
  await sendBirthdayWishes();
  await sendVendorDueAlerts();
  await sendFollowUpAlerts();
  const [channels, notifications] = await Promise.all([
    // The same poll carries the notification count, which everyone keeps.
    canOpen(account.role, "chat").then((open) => (open ? chatOverview(account.employeeId) : [])),
    prisma.notification.count({ where: { userId: account.userId, read: false } }),
  ]);
  // Alerts that arrived since the last poll, for the on-screen pop-ups. The first poll only sets the starting point.
  const now = Date.now();
  const sinceMs = Number(params.get("since"));
  const fresh = sinceMs
    ? await prisma.notification.findMany({
        where: { userId: account.userId, read: false, createdAt: { gt: new Date(sinceMs - 2000) } },
        orderBy: { createdAt: "asc" },
        take: 10,
        select: { id: true, type: true, title: true, body: true, link: true, createdAt: true },
      })
    : [];
  return Response.json({ channels, notifications, fresh, now }, { headers: { "Cache-Control": "no-store" } });
}
