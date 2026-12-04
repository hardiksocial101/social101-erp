import { canOpen } from "@/lib/access";
import { apiAccount, chatOverview } from "@/lib/chat";
import { prisma } from "@/lib/prisma";
import { fireDueReminders } from "@/lib/reminder-alerts";
import { sendBirthdayWishes } from "@/lib/birthdays";
import { sendVendorDueAlerts } from "@/lib/finance";
import { sendFollowUpAlerts } from "@/lib/leads";

export async function GET() {
  const account = await apiAccount();
  if (!account) return Response.json({ error: "Signed out" }, { status: 401 });

  // This poll only runs while a tab is visible, so it doubles as the "online" signal.
  await prisma.employee.updateMany({
    where: { id: account.employeeId, OR: [{ lastSeenAt: null }, { lastSeenAt: { lt: new Date(Date.now() - 45_000) } }] },
    data: { lastSeenAt: new Date() },
  });
  await fireDueReminders();
  await sendBirthdayWishes();
  await sendVendorDueAlerts();
  await sendFollowUpAlerts();
  const [channels, notifications] = await Promise.all([
    // The same poll carries the notification count, which everyone keeps.
    canOpen(account.role, "chat").then((open) => (open ? chatOverview(account.employeeId) : [])),
    prisma.notification.count({ where: { userId: account.userId, read: false } }),
  ]);
  return Response.json({ channels, notifications }, { headers: { "Cache-Control": "no-store" } });
}
