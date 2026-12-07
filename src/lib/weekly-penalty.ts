import "server-only";

import { prisma } from "@/lib/prisma";
import { dateOnly } from "@/lib/date";
import { getWeekRange } from "@/lib/week";

const COMPANY_SETTINGS_ID = "singleton";
const LOOKBACK_WEEKS = 8;
export const PENALTY_NOTE = "Marked absent: weekly work report not submitted.";

/**
 * Lazily sweeps for elapsed work weeks with no WeeklyWorkReport and marks that week's
 * Saturday ABSENT (unless approved leave already covers it). Throttled to once/day via
 * CompanySettings.lastWeeklyPenaltyCheck since there's no cron infra to trigger this yet.
 */
export async function applyMissedWeeklyReportPenalties() {
  const today = dateOnly();

  const settings = await prisma.companySettings.findUnique({ where: { id: COMPANY_SETTINGS_ID } });
  if (settings?.lastWeeklyPenaltyCheck && dateOnly(settings.lastWeeklyPenaltyCheck).getTime() === today.getTime()) {
    return;
  }

  const { start: currentWeekStart } = getWeekRange(today);
  const elapsedWeeks: { start: Date; end: Date }[] = [];
  for (let i = 0; i <= LOOKBACK_WEEKS; i++) {
    const weekStart = new Date(currentWeekStart);
    weekStart.setUTCDate(weekStart.getUTCDate() - i * 7);
    const { start, end } = getWeekRange(weekStart);
    if (end < today) elapsedWeeks.push({ start, end });
  }

  if (elapsedWeeks.length > 0 && settings?.weeklyReportPenalty !== false) {
    const employees = await prisma.employee.findMany({
      where: { user: { role: { not: "ADMIN" } } },
      select: { id: true, dateOfJoining: true, dateOfExit: true, createdAt: true },
    });

    for (const employee of employees) {
      for (const week of elapsedWeeks) {
        if (employee.dateOfJoining > week.end) continue;
        if (employee.dateOfExit && employee.dateOfExit < week.start) continue;
        if (settings?.weeklyPenaltyFrom && dateOnly(settings.weeklyPenaltyFrom) > week.start) continue;
        // No penalty for weeks before they were added here (or the week they were added mid-way).
        if (dateOnly(employee.createdAt) > week.start) continue;

        const [existingReport, approvedLeave] = await Promise.all([
          prisma.weeklyWorkReport.findUnique({
            where: { employeeId_weekStartDate: { employeeId: employee.id, weekStartDate: week.start } },
          }),
          prisma.leaveRequest.findFirst({
            where: {
              employeeId: employee.id,
              status: "APPROVED",
              startDate: { lte: week.end },
              endDate: { gte: week.end },
            },
          }),
        ]);

        if (existingReport || approvedLeave) continue;

        await prisma.attendanceRecord.upsert({
          where: { employeeId_date: { employeeId: employee.id, date: week.end } },
          update: { status: "ABSENT", notes: PENALTY_NOTE },
          create: { employeeId: employee.id, date: week.end, status: "ABSENT", notes: PENALTY_NOTE },
        });
      }
    }
  }

  await prisma.companySettings.upsert({
    where: { id: COMPANY_SETTINGS_ID },
    update: { lastWeeklyPenaltyCheck: today },
    create: { id: COMPANY_SETTINGS_ID, name: "Company", lastWeeklyPenaltyCheck: today },
  });
}
