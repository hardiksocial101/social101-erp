import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { verifySession } from "@/lib/dal";
import { dateOnly, formatDate, formatTime } from "@/lib/date";
import { dueBucket, priorityVariant } from "@/lib/tasks";

export default async function DashboardPage() {
  const session = await verifySession();
  const today = dateOnly();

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
    { label: "In time today", value: myAttendance?.checkIn ? formatTime(myAttendance.checkIn) : "—" },
    { label: "Open tasks", value: openTasks.length },
    { label: "Due today", value: dueToday },
    { label: "Overdue", value: overdue, alert: overdue > 0 },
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
        <h1 className="text-2xl font-semibold text-neutral-900">Welcome, {session.name.split(" ")[0]}</h1>
        <p className="text-sm text-neutral-500">Here&apos;s what&apos;s on your plate today.</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-neutral-500">{s.label}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className={`text-3xl font-semibold ${s.alert ? "text-destructive" : "text-neutral-900"}`}>{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-medium text-neutral-500">Pending &amp; due tasks</CardTitle>
            <Link href="/tasks" className="text-xs text-neutral-500 hover:underline">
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
                      <Badge variant={priorityVariant(task.priority)}>{task.priority}</Badge>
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

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-medium text-neutral-500">Projects I&apos;m working on</CardTitle>
            <Link href="/projects" className="text-xs text-neutral-500 hover:underline">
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
                        <div className="h-1.5 rounded-full bg-neutral-900" style={{ width: `${pct}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-neutral-500">Company today</CardTitle>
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
            <CardTitle className="text-sm font-medium text-neutral-500">Upcoming holidays</CardTitle>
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
