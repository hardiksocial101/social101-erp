import { apiAccount, chatOverview } from "@/lib/chat";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const account = await apiAccount();
  if (!account) return Response.json({ error: "Signed out" }, { status: 401 });
  const [channels, notifications] = await Promise.all([
    chatOverview(account.employeeId),
    prisma.notification.count({ where: { userId: account.userId, read: false } }),
  ]);
  return Response.json({ channels, notifications }, { headers: { "Cache-Control": "no-store" } });
}
