import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CheckInCard } from "@/components/attendance/check-in-card";
import { TodoChecklist } from "@/components/reports/todo-checklist";
import { DailyReportForm } from "@/components/reports/daily-report-form";
import { WeeklyReportForm } from "@/components/reports/weekly-report-form";
import { WeekBreakdown } from "@/components/reports/week-breakdown";
import { TeamWeekPicker } from "@/components/reports/team-week-picker";
import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { dateOnly, formatDate } from "@/lib/date";
import { carryForward } from "@/lib/todo-carry";
import { getWeekRange } from "@/lib/week";
import { weekActivity } from "@/lib/week-activity";
import { locationNeededToday } from "@/lib/in-time";

const DAY = 86_400_000;
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

type Search = { tab?: string; person?: string; week?: string };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const session = await verifySession();
  const today = dateOnly();
  const { start: weekStart, end: weekEnd } = getWeekRange(today);
  const search = await searchParams;
  await carryForward(session.employeeId);
  const attendance = await prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: session.employeeId, date: today } } });

  const [todayList, todayReport, weeklyReport, dailyHistory, weeklyHistory] = await Promise.all([
    prisma.dailyTodoList.findUnique({
      where: { employeeId_date: { employeeId: session.employeeId, date: today } },
      include: { items: { orderBy: { order: "asc" } } },
    }),
    prisma.dailyWorkReport.findUnique({
      where: { employeeId_date: { employeeId: session.employeeId, date: today } },
    }),
    prisma.weeklyWorkReport.findUnique({
      where: { employeeId_weekStartDate: { employeeId: session.employeeId, weekStartDate: weekStart } },
    }),
    prisma.dailyWorkReport.findMany({
      where: { employeeId: session.employeeId, date: { lt: today } },
      orderBy: { date: "desc" },
      take: 7,
    }),
    prisma.weeklyWorkReport.findMany({
      where: { employeeId: session.employeeId, weekStartDate: { lt: weekStart } },
      orderBy: { weekStartDate: "desc" },
      take: 4,
    }),
  ]);
  const [thisWeek, pastWeeks] = await Promise.all([
    weekActivity(session.employeeId, weekStart),
    Promise.all(weeklyHistory.map((r) => weekActivity(session.employeeId, r.weekStartDate))),
  ]);

  // Admins and HR can look at anyone's week; managers at the people who report to them.
  const canSeeTeam = session.role === "ADMIN" || session.role === "HR" || session.role === "MANAGER";
  const team = canSeeTeam ? await teamWeek(session, search, weekStart) : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Reports</h1>
        <p className="text-sm text-neutral-500">Daily and weekly work reports</p>
      </div>

      <Tabs defaultValue={search.tab === "weekly" || (search.tab === "team" && team) ? search.tab : "daily"}>
        <TabsList>
          <TabsTrigger value="daily">Daily</TabsTrigger>
          <TabsTrigger value="weekly">Weekly</TabsTrigger>
          {team && <TabsTrigger value="team">Team weekly</TabsTrigger>}
        </TabsList>

        <TabsContent value="daily" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>
                Today&apos;s tasks — {formatDate(today)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <TodoChecklist items={todayList?.items ?? []} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Daily work report</CardTitle>
            </CardHeader>
            <CardContent>
              <DailyReportForm defaultSummary={todayReport?.summary} defaultBlockers={todayReport?.blockers ?? undefined} />
            </CardContent>
          </Card>

          {todayReport && !attendance?.checkOut && (
            <div className="max-w-sm">
              <CheckInCard checkInTime={attendance?.checkIn ?? null} checkOutTime={null} needLocation={await locationNeededToday(session.employeeId)} />
            </div>
          )}

          {dailyHistory.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Past reports</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {dailyHistory.map((r) => (
                  <div key={r.id} className="border-b border-neutral-100 pb-3 last:border-0 last:pb-0">
                    <p className="text-xs font-medium text-neutral-500">{formatDate(r.date)}</p>
                    <p className="text-sm text-neutral-700">{r.summary}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="weekly" className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>
                Week of {formatDate(weekStart)} – {formatDate(weekEnd)}
              </CardTitle>
              <Badge variant={weeklyReport ? "default" : "secondary"}>
                {weeklyReport ? "Submitted" : "Due Saturday"}
              </Badge>
            </CardHeader>
            <CardContent>
              <WeeklyReportForm defaultSummary={weeklyReport?.summary} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>This week day by day</CardTitle>
            </CardHeader>
            <CardContent>
              <WeekBreakdown week={thisWeek} />
            </CardContent>
          </Card>

          {weeklyHistory.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Past weekly reports</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {weeklyHistory.map((r, i) => (
                  <div key={r.id} className="border-b border-neutral-100 pb-3 last:border-0 last:pb-0">
                    <p className="text-xs font-medium text-neutral-500">
                      {formatDate(r.weekStartDate)} – {formatDate(r.weekEndDate)}
                    </p>
                    <p className="whitespace-pre-line text-sm text-neutral-700">{r.summary}</p>
                    <details className="mt-2">
                      <summary className="cursor-pointer text-sm text-primary">
                        Day by day: {pastWeeks[i].totals.done} of {pastWeeks[i].totals.tasks} tasks done, {pastWeeks[i].totals.pending} pending
                      </summary>
                      <div className="mt-3">
                        <WeekBreakdown week={pastWeeks[i]} />
                      </div>
                    </details>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {team && (
          <TabsContent value="team" className="space-y-6">
            {team.people.length === 0 ? (
              <p className="text-sm text-neutral-500">Nobody reports to you yet.</p>
            ) : (
              <>
                <TeamWeekPicker people={team.people} person={team.person} week={dayKey(team.week.start)} prev={team.prev} next={team.next} />
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle>
                      {team.name}: {formatDate(team.week.start)} – {formatDate(team.week.end)}
                    </CardTitle>
                    <Badge variant={team.report ? "default" : "secondary"}>{team.report ? "Weekly report sent" : "No weekly report"}</Badge>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    {team.report && (
                      <div>
                        <p className="text-xs font-medium text-neutral-500">Weekly report</p>
                        <p className="whitespace-pre-line text-sm text-neutral-700">{team.report.summary}</p>
                      </div>
                    )}
                    <WeekBreakdown week={team.week} />
                  </CardContent>
                </Card>
              </>
            )}
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

/** The week of the person chosen on the Team tab, limited to the people this viewer may see. */
async function teamWeek(session: { role: string; employeeId: string }, search: Search, currentWeek: Date) {
  const employees = await prisma.employee.findMany({
    where: { status: { not: "EXITED" }, id: { not: session.employeeId }, ...(session.role === "MANAGER" ? { managerId: session.employeeId } : {}) },
    select: { id: true, firstName: true, lastName: true },
    orderBy: { firstName: "asc" },
  });
  const people = employees.map((e) => ({ id: e.id, name: `${e.firstName} ${e.lastName}`.trim() }));
  const chosen = people.find((p) => p.id === search.person) ?? people[0];

  const asked = search.week && /^\d{4}-\d{2}-\d{2}$/.test(search.week) ? new Date(search.week) : currentWeek;
  const start = getWeekRange(Number.isNaN(asked.getTime()) || asked > currentWeek ? currentWeek : asked).start;
  const prev = dayKey(new Date(start.getTime() - 7 * DAY));
  const next = start < currentWeek ? dayKey(new Date(start.getTime() + 7 * DAY)) : null;
  if (!chosen) return { people, person: "", name: "", week: await weekActivity(session.employeeId, start), report: null, prev, next };

  const [week, report] = await Promise.all([
    weekActivity(chosen.id, start),
    prisma.weeklyWorkReport.findUnique({ where: { employeeId_weekStartDate: { employeeId: chosen.id, weekStartDate: start } }, select: { summary: true } }),
  ]);
  return { people, person: chosen.id, name: chosen.name, week, report, prev, next };
}
