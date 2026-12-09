import "server-only";

import { leaveDays } from "@/lib/availability";
import { dateOnly } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { shiftMinutes } from "@/lib/work-hours";

const DAY = 86_400_000;

/** Hours counted for a task nobody estimated. */
export const DEFAULT_TASK_HOURS = 2;
/** Share of the working day that goes to task work: the rest is meetings, chat and breaks. */
export const FOCUS = 0.75;

export const CREATIVE_ROLES = ["GRAPHIC_DESIGNER", "VIDEO_EDITOR", "PHOTOGRAPHER", "CINEMATOGRAPHER"] as const;

export type LoadStatus = "OVER" | "BUSY" | "FREE";

export const LOAD_LABEL: Record<LoadStatus, string> = { OVER: "Overloaded", BUSY: "Busy", FREE: "Has room" };

/** Under 70% of the week's hours there is room for more; over 100% the week is already full. */
export const loadStatus = (percent: number): LoadStatus => (percent > 100 ? "OVER" : percent >= 70 ? "BUSY" : "FREE");

export type PersonLoad = {
  id: string;
  name: string;
  designation: string | null;
  jobRole: string | null;
  openTasks: number;
  overdue: number;
  undated: number;
  /** Task hours due in the window (late ones included) against the hours available in it. */
  week: { hours: number; capacity: number };
  fortnight: { hours: number; capacity: number };
  leaveDays: number;
  todayItems: { done: number; total: number };
};

/** Hours a person can give to tasks across the days between two dates, counting shifts, holidays and their leave. */
function capacityFor(days: Date[], leave: Set<number> | undefined, holidays: Set<number>, schedule: Parameters<typeof shiftMinutes>[1]) {
  let hours = 0;
  let off = 0;
  for (const day of days) {
    const t = day.getTime();
    const minutes = shiftMinutes(day, schedule);
    if (!minutes || holidays.has(t)) continue;
    if (leave?.has(t)) {
      off += 1;
      continue;
    }
    hours += (minutes / 60) * FOCUS;
  }
  return { hours, off };
}

/** What each active person is carrying and how much room they have over the next one and two weeks. */
export async function teamLoad(options: { employeeIds?: string[]; jobRoles?: readonly string[] } = {}): Promise<PersonLoad[]> {
  const today = dateOnly();
  const weekEnd = new Date(today.getTime() + 6 * DAY);
  const fortnightEnd = new Date(today.getTime() + 13 * DAY);
  const days = Array.from({ length: 14 }, (_, i) => new Date(today.getTime() + i * DAY));

  const [settings, people, holidays] = await Promise.all([
    getSettings(),
    prisma.employee.findMany({
      where: {
        status: { not: "EXITED" },
        ...(options.employeeIds && { id: { in: options.employeeIds } }),
        ...(options.jobRoles && { jobRole: { in: [...options.jobRoles] } }),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        designation: true,
        jobRole: true,
        taskAssignments: { where: { task: { status: { not: "DONE" } } }, select: { task: { select: { dueDate: true, estimateHours: true } } } },
        dailyTodoLists: { where: { date: today }, select: { items: { select: { completed: true } } } },
      },
      orderBy: { firstName: "asc" },
    }),
    prisma.holiday.findMany({ where: { date: { gte: today, lte: fortnightEnd }, isOptional: false }, select: { date: true } }),
  ]);
  const away = await leaveDays(people.map((p) => p.id), today, fortnightEnd);
  const holidayDays = new Set(holidays.map((h) => h.date.getTime()));

  return people.map((p) => {
    const tasks = p.taskAssignments.map((a) => a.task);
    const hoursDue = (until: Date) => tasks.filter((t) => t.dueDate && t.dueDate <= until).reduce((sum, t) => sum + (t.estimateHours ?? DEFAULT_TASK_HOURS), 0);
    const leave = away.get(p.id);
    const week = capacityFor(days.slice(0, 7), leave, holidayDays, settings);
    const fortnight = capacityFor(days, leave, holidayDays, settings);
    const items = p.dailyTodoLists.flatMap((l) => l.items);
    return {
      id: p.id,
      name: `${p.firstName} ${p.lastName}`,
      designation: p.designation,
      jobRole: p.jobRole,
      openTasks: tasks.length,
      overdue: tasks.filter((t) => t.dueDate && t.dueDate < today).length,
      undated: tasks.filter((t) => !t.dueDate).length,
      week: { hours: hoursDue(weekEnd), capacity: week.hours },
      fortnight: { hours: hoursDue(fortnightEnd), capacity: fortnight.hours },
      leaveDays: fortnight.off,
      todayItems: { done: items.filter((i) => i.completed).length, total: items.length },
    };
  });
}

export const percentOf = (load: { hours: number; capacity: number }) => (load.capacity > 0 ? Math.round((load.hours / load.capacity) * 100) : load.hours > 0 ? 999 : 0);
export const freeHours = (load: { hours: number; capacity: number }) => Math.max(load.capacity - load.hours, 0);

/** The person among these with the most room over the next two weeks. */
export async function leastLoaded(employeeIds: string[]) {
  if (employeeIds.length <= 1) return employeeIds[0] ?? null;
  const loads = await teamLoad({ employeeIds });
  loads.sort((a, b) => freeHours(b.fortnight) - freeHours(a.fortnight));
  return loads[0]?.id ?? null;
}

/** "· 9h free this week" or "· full this week", to show beside a name when giving someone work. */
export async function loadHints(employeeIds: string[]) {
  const hints = new Map<string, string>();
  if (!employeeIds.length) return hints;
  for (const p of await teamLoad({ employeeIds })) {
    const free = freeHours(p.week);
    hints.set(p.id, p.week.capacity === 0 ? "away this week" : free < 1 ? "full this week" : `${Math.round(free)}h free this week`);
  }
  return hints;
}
