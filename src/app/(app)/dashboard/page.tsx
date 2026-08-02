import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { verifySession } from "@/lib/dal";

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export default async function DashboardPage() {
  const session = await verifySession();

  const [employeeCount, presentToday, pendingLeaveCount, upcomingHolidays] = await Promise.all([
    prisma.employee.count({ where: { status: "ACTIVE" } }),
    prisma.attendanceRecord.count({
      where: { date: startOfToday(), checkIn: { not: null } },
    }),
    prisma.leaveRequest.count({ where: { status: "PENDING" } }),
    prisma.holiday.findMany({
      where: { date: { gte: startOfToday() } },
      orderBy: { date: "asc" },
      take: 3,
    }),
  ]);

  const stats = [
    { label: "Active employees", value: employeeCount },
    { label: "Checked in today", value: presentToday },
    { label: "Pending leave requests", value: pendingLeaveCount },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Welcome, {session.name.split(" ")[0]}</h1>
        <p className="text-sm text-neutral-500">Here&apos;s what&apos;s happening today.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-neutral-500">{s.label}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold text-neutral-900">{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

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
                  <span className="text-neutral-500">
                    {h.date.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
