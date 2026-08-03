import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TodoChecklist } from "@/components/reports/todo-checklist";
import { DailyReportForm } from "@/components/reports/daily-report-form";
import { WeeklyReportForm } from "@/components/reports/weekly-report-form";
import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { dateOnly, formatDate } from "@/lib/date";
import { getWeekRange } from "@/lib/week";

export default async function ReportsPage() {
  const session = await verifySession();
  const today = dateOnly();
  const { start: weekStart, end: weekEnd } = getWeekRange(today);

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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Reports</h1>
        <p className="text-sm text-neutral-500">Daily and weekly work reports</p>
      </div>

      <Tabs defaultValue="daily">
        <TabsList>
          <TabsTrigger value="daily">Daily</TabsTrigger>
          <TabsTrigger value="weekly">Weekly</TabsTrigger>
        </TabsList>

        <TabsContent value="daily" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-neutral-500">
                Today&apos;s tasks — {formatDate(today)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <TodoChecklist items={todayList?.items ?? []} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-neutral-500">Daily work report</CardTitle>
            </CardHeader>
            <CardContent>
              <DailyReportForm defaultSummary={todayReport?.summary} defaultBlockers={todayReport?.blockers ?? undefined} />
            </CardContent>
          </Card>

          {dailyHistory.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium text-neutral-500">Past reports</CardTitle>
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
              <CardTitle className="text-sm font-medium text-neutral-500">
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

          {weeklyHistory.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium text-neutral-500">Past weekly reports</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {weeklyHistory.map((r) => (
                  <div key={r.id} className="border-b border-neutral-100 pb-3 last:border-0 last:pb-0">
                    <p className="text-xs font-medium text-neutral-500">
                      {formatDate(r.weekStartDate)} – {formatDate(r.weekEndDate)}
                    </p>
                    <p className="text-sm text-neutral-700">{r.summary}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
