import { NextRequest } from "next/server";
import { upcomingBirthdays } from "@/lib/birthdays";
import { toIcs } from "@/lib/calendar";
import { prisma } from "@/lib/prisma";

// A private feed address that calendar apps can subscribe to. Resetting it cuts off old copies.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.ics$/, "");
  const employee = token.length >= 20 ? await prisma.employee.findUnique({ where: { calendarToken: token }, include: { user: true } }) : null;
  if (!employee || employee.status === "EXITED" || employee.user.status !== "ACTIVE") return new Response("Not found", { status: 404 });
  const idle = employee.calendarUsedAt ? Date.now() - employee.calendarUsedAt.getTime() : 0;
  if (idle > 60 * 86_400_000) return new Response("This calendar address has expired. Make a new one in the app.", { status: 404 });
  if (!employee.calendarUsedAt || idle > 86_400_000) await prisma.employee.update({ where: { id: employee.id }, data: { calendarUsedAt: new Date() } });
  const events = await prisma.calendarEvent.findMany({
    where: {
      startsAt: { gte: new Date(Date.now() - 30 * 86_400_000), lte: new Date(Date.now() + 365 * 86_400_000) },
      OR: [{ ownerId: employee.id }, { attendees: { some: { employeeId: employee.id } } }],
    },
    orderBy: { startsAt: "asc" },
  });
  const birthdays = (await upcomingBirthdays(365)).map((b) => ({ id: `birthday-${b.id}-${b.date.getUTCFullYear()}`, title: `🎂 ${b.firstName} ${b.lastName}'s birthday`, date: b.date }));
  return new Response(toIcs(events.map((e) => ({ ...e, updated: e.createdAt })), birthdays), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=300" },
  });
}
