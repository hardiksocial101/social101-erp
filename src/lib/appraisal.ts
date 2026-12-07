import "server-only";

import { leaveDays } from "@/lib/availability";
import { monthKey, monthRange, shiftMonth } from "@/lib/content";
import { dateOnly } from "@/lib/date";
import { achievement } from "@/lib/kpis";
import { prisma } from "@/lib/prisma";
import { scoreDay } from "@/lib/productivity";
import type { RatingKey } from "@/lib/ratings";
import { getSettings } from "@/lib/settings";
import { getWeekRange, isWorkday } from "@/lib/week";
import { minutesOf, shiftFor } from "@/lib/work-hours";

const IST = 5.5 * 3600_000;
/** How many thank-yous one person may give from Monday to Sunday. */
export const THANKS_PER_WEEK = 2;

/** The moment the current week began: Monday, midnight in India. */
export function thanksWeekStart() {
  return new Date(getWeekRange(new Date()).start.getTime() - IST);
}

/** Monthly counts that earn full marks. */
const THANKS_FOR_FULL = 3;
const IDEA_POINTS_FOR_FULL = 4;

/** Which parts of a client's rating reflect each function's work. */
const ROLE_RATINGS: Record<string, (RatingKey | "overall")[]> = {
  BRAND_STRATEGIST: ["content", "overall"],
  GRAPHIC_DESIGNER: ["design"],
  VIDEO_EDITOR: ["video"],
  WEB_DEVELOPER: ["website"],
  SEO_ADS_MANAGER: ["ads", "seo"],
  PRODUCTION_HEAD: ["video", "overall"],
  PHOTOGRAPHER: ["design", "video"],
  CINEMATOGRAPHER: ["video"],
};

export type PartKey = "punctuality" | "productivity" | "clientRating" | "teamwork" | "ideas";
export type Part = { key: PartKey; label: string; score: number | null; weight: number; detail: string };
export type Scorecard = { parts: Part[]; total: number | null };

export function periodRange(key: string) {
  const quarter = key.match(/^(20\d{2})-Q([1-4])$/);
  if (quarter) {
    const first = `${quarter[1]}-${String((Number(quarter[2]) - 1) * 3 + 1).padStart(2, "0")}`;
    const start = monthRange(first).start;
    const end = monthRange(shiftMonth(first, 3)).start;
    const name = (d: Date) => d.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" });
    return { key, start, end, months: 3, label: `${name(start)} – ${name(new Date(end.getTime() - 86_400_000))} ${quarter[1]}` };
  }
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(key)) return null;
  const { start, end } = monthRange(key);
  return { key, start, end, months: 1, label: start.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }) };
}

/** The last six months and the last three quarters, newest first. */
export function periodOptions() {
  const now = monthKey(dateOnly());
  const quarterOf = (m: string) => `${m.slice(0, 4)}-Q${Math.floor((Number(m.slice(5)) - 1) / 3) + 1}`;
  const keys = [...Array.from({ length: 6 }, (_, i) => shiftMonth(now, -i)), ...Array.from({ length: 3 }, (_, i) => quarterOf(shiftMonth(now, -3 * i)))];
  return keys.map((k) => periodRange(k)!);
}

export function grade(total: number) {
  if (total >= 85) return "Outstanding";
  if (total >= 70) return "Strong";
  if (total >= 55) return "Steady";
  return "Needs support";
}

const mean = (list: number[]) => (list.length ? list.reduce((s, n) => s + n, 0) / list.length : null);
const round = (n: number | null) => (n === null ? null : Math.round(n));

/** Works out the scorecard of each of these people for a period, from records already in the system. */
export async function scorecards(periodKey: string, employeeIds: string[]) {
  const period = periodRange(periodKey)!;
  const settings = await getSettings();
  const today = dateOnly();
  const until = period.end < today ? period.end : today; // days that are over
  const dates = { gte: period.start, lt: period.end };
  const instants = { gte: new Date(period.start.getTime() - IST), lt: new Date(period.end.getTime() - IST) };
  const mine = { employeeId: { in: employeeIds } };

  const [employees, attendance, holidays, todos, reports, tasks, ratings, allocations, led, kpiValues, thanks, ideas] = await Promise.all([
    prisma.employee.findMany({ where: { id: { in: employeeIds } }, select: { id: true, dateOfJoining: true, dateOfExit: true } }),
    prisma.attendanceRecord.findMany({ where: { ...mine, date: dates } }),
    prisma.holiday.findMany({ where: { date: dates, isOptional: false } }),
    prisma.dailyTodoList.findMany({ where: { ...mine, date: dates }, include: { items: true } }),
    prisma.dailyWorkReport.findMany({ where: { ...mine, date: dates }, select: { employeeId: true, date: true } }),
    prisma.task.findMany({ where: { dueDate: { gte: period.start, lt: until }, assignees: { some: mine } }, select: { dueDate: true, completedAt: true, assignees: true } }),
    prisma.clientRating.findMany({ where: { weekStart: dates } }),
    prisma.clientAllocation.findMany({ where: mine }),
    prisma.client.findMany({ where: { OR: [{ teamLeaderId: { in: employeeIds } }, { accountManagerId: { in: employeeIds } }] }, select: { id: true, teamLeaderId: true, accountManagerId: true } }),
    prisma.kpiValue.findMany({ where: { periodStart: dates, kpi: { clientId: { not: null }, jobRole: { not: null } } }, include: { kpi: true } }),
    prisma.kudos.findMany({ where: { toId: { in: employeeIds }, createdAt: instants } }),
    prisma.idea.findMany({ where: { authorId: { in: employeeIds }, createdAt: instants }, select: { authorId: true, status: true } }),
  ]);

  const holidayTimes = new Set(holidays.map((h) => h.date.getTime()));
  const onLeave = await leaveDays(employeeIds, period.start, period.end);
  // The cut-off is that day's start (Saturday has its own) plus the grace time.
  const latestIn = (day: Date) => minutesOf(shiftFor(day, settings)?.start ?? settings.weekdayStart) + settings.graceMinutes;
  const minutesInIndia = (d: Date) => Math.floor((d.getTime() + IST) / 60_000) % 1440;

  return new Map<string, Scorecard>(
    employees.map((person) => {
      const id = person.id;
      const records = attendance.filter((a) => a.employeeId === id);

      // Punctuality: days arrived by the cut-off, out of days expected in.
      const expected = records.filter((a) => a.status === "ABSENT" || (a.checkIn && ["PRESENT", "WFH", "HALF_DAY"].includes(a.status)));
      const inTime = expected.filter((a) => a.status !== "ABSENT" && minutesInIndia(a.checkIn!) <= latestIn(a.date)).length;

      // Daily plans: every working day since joining that wasn't leave or a holiday.
      const off = new Set(records.filter((a) => ["ON_LEAVE", "HOLIDAY", "WEEKEND"].includes(a.status)).map((a) => a.date.getTime()));
      const first = person.dateOfJoining > period.start ? dateOnly(person.dateOfJoining) : period.start;
      const dayScores: number[] = [];
      for (let t = first.getTime(); t < until.getTime() && (!person.dateOfExit || t <= person.dateOfExit.getTime()); t += 86_400_000) {
        if (!isWorkday(new Date(t)) || holidayTimes.has(t) || off.has(t) || onLeave.get(id)?.has(t)) continue;
        const todo = todos.find((l) => l.employeeId === id && l.date.getTime() === t);
        dayScores.push(scoreDay(todo, reports.some((r) => r.employeeId === id && r.date.getTime() === t)).score);
      }
      const due = tasks.filter((t) => t.assignees.some((a) => a.employeeId === id));
      const onTime = due.filter((t) => t.completedAt && dateOnly(t.completedAt) <= t.dueDate!).length;
      const roles = allocations.filter((a) => a.employeeId === id);
      const kpiScores = kpiValues
        .filter((v) => roles.some((r) => r.clientId === v.kpi.clientId && r.jobRole === v.kpi.jobRole))
        .map((v) => Math.min(achievement(v.value, v.kpi.target, v.kpi.lowerIsBetter), 100));

      const plan = mean(dayScores);
      const taskRate = due.length ? (onTime / due.length) * 100 : null;
      const kpiRate = mean(kpiScores);
      const productivity = mean([plan, taskRate, kpiRate].filter((n): n is number => n !== null));

      // Client ratings, reading the parts that match this person's function on each client.
      const leads = new Set(led.filter((c) => c.teamLeaderId === id || c.accountManagerId === id).map((c) => c.id));
      const rated = ratings.flatMap((r) => {
        const here = roles.filter((a) => a.clientId === r.clientId);
        if (!here.length && !leads.has(r.clientId)) return [];
        const fields = new Set(here.flatMap((a) => ROLE_RATINGS[a.jobRole] ?? []));
        if (leads.has(r.clientId)) fields.add("overall");
        const values = [...fields].map((f) => r[f]).filter((n): n is number => n !== null);
        return [((mean(values) ?? r.overall) / 5) * 100];
      });

      // Thanks from colleagues: one per person per week counts, so a flurry from one friend doesn't.
      const counted = new Set(thanks.filter((k) => k.toId === id).map((k) => `${k.fromId}:${getWeekRange(k.createdAt).start.getTime()}`)).size;
      const own = ideas.filter((i) => i.authorId === id);
      const used = own.filter((i) => i.status === "PLANNED").length;
      const points = own.length + used * 2;

      const parts: Part[] = [
        { key: "punctuality", label: "Punctuality", weight: settings.weightPunctuality, score: expected.length ? Math.round((inTime / expected.length) * 100) : null, detail: expected.length ? `In by the cut-off on ${inTime} of ${expected.length} days` : "No attendance yet" },
        {
          key: "productivity",
          label: "Productivity",
          weight: settings.weightProductivity,
          score: round(productivity),
          detail: [plan !== null && `daily plans ${Math.round(plan)}%`, taskRate !== null && `tasks on time ${onTime}/${due.length}`, kpiRate !== null && `client KPIs ${Math.round(kpiRate)}%`].filter(Boolean).join(" · ") || "Nothing to measure yet",
        },
        { key: "clientRating", label: "Client rating", weight: settings.weightClientRating, score: round(mean(rated)), detail: rated.length ? `${rated.length} weekly ratings from your clients` : "No client ratings in this period" },
        { key: "teamwork", label: "Helping each other", weight: settings.weightTeamwork, score: Math.min(Math.round((counted / (THANKS_FOR_FULL * period.months)) * 100), 100), detail: `${counted} thank-yous from colleagues (${THANKS_FOR_FULL * period.months} for full marks)` },
        { key: "ideas", label: "Ideas", weight: settings.weightIdeas, score: Math.min(Math.round((points / (IDEA_POINTS_FOR_FULL * period.months)) * 100), 100), detail: `${own.length} added, ${used} taken into a calendar` },
      ];
      // A part with nothing to measure is left out and the other weights fill its place.
      const measured = parts.filter((p) => p.score !== null && p.weight > 0);
      const weight = measured.reduce((s, p) => s + p.weight, 0);
      return [id, { parts, total: weight ? Math.round(measured.reduce((s, p) => s + p.score! * p.weight, 0) / weight) : null }];
    })
  );
}
