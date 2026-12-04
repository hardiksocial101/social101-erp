import Link from "next/link";
import { ChevronLeft, ChevronRight, Video } from "lucide-react";
import { resetCalendarFeed } from "@/app/actions/calendar";
import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { leaveBetween } from "@/lib/availability";
import { birthdaysBetween } from "@/lib/birthdays";
import { canSeeEvent } from "@/lib/calendar";
import { dateOnly, formatDate, formatTime } from "@/lib/date";
import { appLink } from "@/lib/mail";
import { peopleOptions } from "@/lib/pickers";
import { prisma } from "@/lib/prisma";
import { periodFor } from "@/lib/report-periods";
import { cn } from "@/lib/utils";

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ week?: string; who?: string }> }) {
  const session = await requireModule("calendar");
  const params = await searchParams;
  const base = /^\d{4}-\d{2}-\d{2}$/.test(params.week ?? "") ? new Date(params.week!) : dateOnly();
  const monday = periodFor("WEEKLY", base);
  const people = await peopleOptions();
  const ceo = await prisma.employee.findFirst({ where: { user: { role: "ADMIN" }, status: { not: "EXITED" } }, orderBy: { createdAt: "asc" } });
  const admin = session.role === "ADMIN";
  const allowed = admin || session.role === "HR" ? people.map((p) => p.id) : [session.employeeId, ceo?.id];
  const who = params.who && allowed.includes(params.who) ? params.who : session.employeeId;

  // Day boundaries are India midnight.
  const from = new Date(monday.getTime() - 5.5 * 3600_000);
  const events = await prisma.calendarEvent.findMany({
    where: { startsAt: { gte: from, lt: new Date(from.getTime() + 7 * 86_400_000) }, OR: [{ ownerId: who }, { attendees: { some: { employeeId: who } } }] },
    include: { attendees: true, owner: true },
    orderBy: { startsAt: "asc" },
  });
  const me = await prisma.employee.findUniqueOrThrow({ where: { id: session.employeeId }, select: { calendarToken: true, calendarUsedAt: true } });
  const days = Array.from({ length: 7 }, (_, i) => new Date(monday.getTime() + i * 86_400_000));
  const leave = await leaveBetween(days[0], days[6]);
  const birthdays = await birthdaysBetween(days[0], days[6]);
  const shift = (n: number) => `/calendar?week=${new Date(monday.getTime() + n * 7 * 86_400_000).toISOString().slice(0, 10)}&who=${who}`;
  const arrow = "grid size-9 place-items-center rounded-full border border-input bg-card hover:bg-accent";
  const feedPath = me.calendarToken ? `/api/calendar/${me.calendarToken}.ics` : null;
  const feedExpired = Boolean(me.calendarUsedAt && new Date().getTime() - me.calendarUsedAt.getTime() > 60 * 86_400_000);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Calendar</h1>
          <p className="text-sm text-neutral-500">Meetings and work blocks.</p>
        </div>
        <Button nativeButton={false} render={<Link href={`/calendar/new?who=${who}`}>New event</Link>} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Link href={shift(-1)} aria-label="Previous week" className={arrow}><ChevronLeft className="size-4" /></Link>
        <span className="font-semibold">Week of {formatDate(monday)}</span>
        <Link href={shift(1)} aria-label="Next week" className={arrow}><ChevronRight className="size-4" /></Link>
        <form className="ml-auto flex gap-2">
          <input type="hidden" name="week" value={monday.toISOString().slice(0, 10)} />
          <select name="who" defaultValue={who} aria-label="Whose calendar" className={cn(selectClass, "w-64")}>
            {people.filter((p) => allowed.includes(p.id)).map((p) => (
              <option key={p.id} value={p.id}>{p.id === session.employeeId ? "My calendar" : p.id === ceo?.id ? `CEO · ${p.label}` : p.label}</option>
            ))}
          </select>
          <Button type="submit" variant="outline">View</Button>
        </form>
      </div>
      <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-4">
        {days.map((day) => {
          const list = events.filter((e) => dateOnly(e.startsAt).getTime() === day.getTime());
          return (
            <Card key={day.getTime()} className={day.getTime() === dateOnly().getTime() ? "ring-primary" : undefined}>
              <CardContent className="space-y-2">
                <p className="text-xs font-semibold uppercase">{day.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}</p>
                {leave.some((l) => l.startDate <= day && l.endDate >= day) && (
                  <p className="rounded-lg bg-accent px-2 py-1 text-xs text-accent-foreground">On leave: {leave.filter((l) => l.startDate <= day && l.endDate >= day).map((l) => l.employee.firstName).join(", ")}</p>
                )}
                {birthdays.filter((b) => b.date.getTime() === day.getTime()).map((b) => (
                  <p key={b.id} className="rounded-lg bg-[#fbf0d9] px-2 py-1 text-xs text-warning">🎂 {b.firstName} {b.lastName}</p>
                ))}
                {list.length === 0 && <p className="text-xs text-neutral-400">{leave.some((l) => l.employeeId === who && l.startDate <= day && l.endDate >= day) ? "On leave" : "Free"}</p>}
                {list.map((e) => {
                  const visible = canSeeEvent(session, e);
                  const body = (
                    <>
                      <p className="text-xs text-neutral-500">{formatTime(e.startsAt)} – {formatTime(e.endsAt)}</p>
                      {/* Without access, only the busy time is shown. */}
                      <p className="text-sm font-medium break-words">{visible ? e.title : "Busy"}</p>
                      {visible && e.meetUrl && <p className="flex items-center gap-1 text-xs text-primary"><Video className="size-3" /> Meet</p>}
                    </>
                  );
                  return visible ? (
                    <Link key={e.id} href={`/calendar/${e.id}`} className="block rounded-xl bg-muted p-2 hover:bg-accent">{body}</Link>
                  ) : (
                    <div key={e.id} className="rounded-xl bg-muted p-2">{body}</div>
                  );
                })}
              </CardContent>
            </Card>
          );
        })}
      </div>
      <Card className="max-w-3xl">
        <CardContent className="space-y-2 text-sm">
          <p className="font-semibold">See this in Google Calendar</p>
          <p className="text-neutral-500">In Google Calendar choose “Other calendars → From URL” and paste your private feed address. Google refreshes it every few hours. Keep it to yourself. An address no calendar has used for 60 days stops working.</p>
          {feedExpired && <p className="font-semibold text-destructive">This address has expired. Replace it below.</p>}
          {feedPath && <p className="rounded-lg bg-muted p-2 font-mono text-xs break-all">{appLink(feedPath) ?? `https://<this site>${feedPath}`}</p>}
          <form action={resetCalendarFeed}><Button type="submit" size="sm" variant="outline">{feedPath ? "Replace the address" : "Create my feed address"}</Button></form>
        </CardContent>
      </Card>
    </div>
  );
}
