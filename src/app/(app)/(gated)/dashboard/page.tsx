import Link from "next/link";
import { AlarmClock, CircleAlert, ListChecks, Sunrise } from "lucide-react";
import { ContentQueue } from "@/components/content/content-queue";
import { LeadsCard } from "@/components/crm/leads-card";
import { RetainerApprovals } from "@/components/finance/retainers";
import { AwayCard } from "@/components/leave/away-card";
import { BirthdayCard } from "@/components/layout/birthday-card";
import { LearningCard } from "@/components/learning/learning-card";
import { ReminderCard } from "@/components/agency/reminder-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { allowedModules } from "@/lib/access";
import type { ModuleKey } from "@/lib/modules";
import { prisma } from "@/lib/prisma";
import { verifySession } from "@/lib/dal";
import { dateOnly, formatDate, formatTime } from "@/lib/date";
import { dueBucket, priorityVariant } from "@/lib/tasks";
import { humanize } from "@/lib/utils";

function greeting() {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(new Date()));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function formatToday() {
  return new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
}

export default async function DashboardPage() {
  const session = await verifySession();
  const today = dateOnly();
  const allowed = await allowedModules(session.role);
  const has = (key: ModuleKey) => allowed.includes(key);

  const [myAttendance, openTasks, myProjects, employeeCount, presentToday, pendingLeaveCount, upcomingHolidays] =
    await Promise.all([
      prisma.attendanceRecord.findUnique({
        where: { employeeId_date: { employeeId: session.employeeId, date: today } },
      }),
      prisma.task.findMany({
        where: { status: { not: "DONE" }, assignees: { some: { employeeId: session.employeeId } } },
        include: { project: { include: { client: { select: { name: true } } } } },
        orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
      }),
      prisma.project.findMany({
        where: {
          status: { in: ["PLANNING", "ACTIVE"] },
          OR: [{ ownerId: session.employeeId }, { members: { some: { employeeId: session.employeeId } } }],
        },
        include: { client: { select: { name: true } }, tasks: { select: { status: true } } },
        orderBy: { dueDate: "asc" },
      }),
      prisma.employee.count({ where: { status: "ACTIVE" } }),
      prisma.attendanceRecord.count({ where: { date: today, checkIn: { not: null } } }),
      prisma.leaveRequest.count({ where: { status: "PENDING" } }),
      prisma.holiday.findMany({ where: { date: { gte: today } }, orderBy: { date: "asc" }, take: 3 }),
    ]);

  const buckets = openTasks.map((t) => ({ task: t, bucket: dueBucket(t.dueDate, t.status, today) }));
  const overdue = buckets.filter((b) => b.bucket === "overdue").length;
  const dueToday = buckets.filter((b) => b.bucket === "today").length;

  const stats = [
    { label: "In time today", value: myAttendance?.checkIn ? formatTime(myAttendance.checkIn) : "—", icon: Sunrise },
    ...(has("tasks")
      ? [
          { label: "Open tasks", value: openTasks.length, icon: ListChecks },
          { label: "Due today", value: dueToday, icon: AlarmClock },
          { label: "Overdue", value: overdue, alert: overdue > 0, icon: CircleAlert },
        ]
      : []),
  ];

  const companyStats = [
    { label: "Active employees", value: employeeCount },
    { label: "Checked in today", value: presentToday },
    { label: "Pending leave requests", value: pendingLeaveCount },
  ];

  // Most urgent first: overdue, then due today, then the rest by due date.
  const order = { overdue: 0, today: 1, upcoming: 2, none: 3 } as const;
  const topTasks = [...buckets].sort((a, b) => order[a.bucket] - order[b.bucket]).slice(0, 5);

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">{formatToday()}</p>
        <h1 className="page-title mt-2">
          {greeting()}, <span className="accent-serif text-[1.2em]">{session.name.split(" ")[0]}</span>
        </h1>
        <p className="mt-1 text-sm text-neutral-500">Here&apos;s what&apos;s on your plate today.</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map(({ label, value, alert, icon: Icon }) => (
          <Card key={label} className="transition-transform duration-200 hover:-translate-y-0.5">
            <CardContent>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-neutral-500">{label}</p>
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-primary">
                  <Icon className="size-4" />
                </span>
              </div>
              <p className={`mt-3 text-3xl font-bold tracking-tight tabular-nums ${alert ? "text-destructive" : "text-neutral-900"}`}>
                {value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {session.role === "ADMIN" && <RetainerApprovals />}
      {has("reminders") && <ReminderCard employeeId={session.employeeId} allowed={allowed} />}
      {has("leads") && <LeadsCard employeeId={session.employeeId} />}
      {has("content") && <ContentQueue session={session} />}
      {has("learning") && <LearningCard employeeId={session.employeeId} />}
      {has("availability") && <AwayCard />}
      <BirthdayCard />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {has("tasks") && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Pending &amp; due tasks</CardTitle>
              <Link href="/tasks" className="text-xs font-semibold text-primary hover:underline">
                View all
              </Link>
            </CardHeader>
            <CardContent>
              {topTasks.length === 0 ? (
                <p className="text-sm text-neutral-500">No open tasks assigned to you.</p>
              ) : (
                <ul className="space-y-3">
                  {topTasks.map(({ task, bucket }) => (
                    <li key={task.id} className="flex items-center justify-between gap-3 text-sm">
                      <div>
                        <Link href={`/tasks/${task.id}`} className="font-medium text-neutral-900 hover:underline">
                          {task.title}
                        </Link>
                        <p className="text-xs text-neutral-500">
                          {task.project.client.name} / {task.project.name}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={priorityVariant(task.priority)}>{humanize(task.priority)}</Badge>
                        {task.dueDate && (
                          <span className={`text-xs ${bucket === "overdue" ? "text-destructive" : "text-neutral-500"}`}>
                            {bucket === "today" ? "Today" : formatDate(task.dueDate)}
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        )}

        {has("projects") && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Projects I&apos;m working on</CardTitle>
              <Link href="/projects" className="text-xs font-semibold text-primary hover:underline">
                View all
              </Link>
            </CardHeader>
            <CardContent>
              {myProjects.length === 0 ? (
                <p className="text-sm text-neutral-500">You aren&apos;t on any active projects.</p>
              ) : (
                <ul className="space-y-3">
                  {myProjects.map((p) => {
                    const done = p.tasks.filter((t) => t.status === "DONE").length;
                    const pct = p.tasks.length ? Math.round((done / p.tasks.length) * 100) : 0;
                    return (
                      <li key={p.id} className="text-sm">
                        <div className="flex justify-between">
                          <Link href={`/projects/${p.id}`} className="font-medium text-neutral-900 hover:underline">
                            {p.name}
                          </Link>
                          <span className="text-neutral-500">{pct}%</span>
                        </div>
                        <p className="text-xs text-neutral-500">{p.client.name}</p>
                        <div className="mt-1 h-1.5 rounded-full bg-neutral-100">
                          <div className="h-1.5 rounded-full bg-primary" style={{ width: `${pct}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Company today</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-2 text-sm">
              {companyStats.map((s) => (
                <div key={s.label} className="flex justify-between">
                  <dt className="text-neutral-500">{s.label}</dt>
                  <dd className="font-medium text-neutral-900">{s.value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Upcoming holidays</CardTitle>
          </CardHeader>
          <CardContent>
            {upcomingHolidays.length === 0 ? (
              <p className="text-sm text-neutral-500">No upcoming holidays.</p>
            ) : (
              <ul className="space-y-2">
                {upcomingHolidays.map((h) => (
                  <li key={h.id} className="flex justify-between text-sm">
                    <span className="text-neutral-700">{h.name}</span>
                    <span className="text-neutral-500">{formatDate(h.date)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
