import "server-only";

import { AREA_LABEL, CALENDAR_DUE_DAY, MONTHLY_REPORT_DUE_DAY } from "@/lib/agency";
import { monthKey, monthRange, shiftMonth } from "@/lib/content";
import { dateOnly, formatDate } from "@/lib/date";
import { periodFor } from "@/lib/report-periods";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";

export type Reminder = { title: string; detail: string; link: string; overdue: boolean };

/** Days before the calendar deadline from which the reminder starts to show. */
const CALENDAR_NOTICE_DAY = 10;

/**
 * What this person still owes their clients: missed posts, next month's calendar, and weekly and
 * monthly reports. Strategists answer for social media; the SEO & ads manager for ads and SEO.
 */
export async function remindersFor(employeeId: string): Promise<Reminder[]> {
  const today = dateOnly();
  const clients = await prisma.client.findMany({
    where: {
      status: "ACTIVE",
      OR: [{ teamLeaderId: employeeId }, { allocations: { some: { employeeId } } }],
    },
    include: { services: true, allocations: { where: { employeeId } } },
  });
  if (clients.length === 0) return [];

  const thisMonth = monthKey(today);
  const nextMonth = shiftMonth(thisMonth, 1);
  const lastMonth = shiftMonth(thisMonth, -1);
  const day = today.getUTCDate();
  const thisWeek = periodFor("WEEKLY", today);
  const lastWeek = new Date(thisWeek.getTime() - 7 * 86_400_000);
  const name = (key: string) => monthRange(key).start.toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });
  const reminders: Reminder[] = [];

  for (const client of clients) {
    const roles = client.allocations.map((a) => a.jobRole);
    const leads = client.teamLeaderId === employeeId;
    const strategist = roles.includes("BRAND_STRATEGIST");
    const adsManager = roles.includes("SEO_ADS_MANAGER");
    const has = (service: string) => client.services.some((s) => s.service === service);
    // Nothing is owed for periods before the client was set up here.
    const since = client.onboardedAt ? dateOnly(client.onboardedAt) : null;
    if (!since) continue;

    // Domains, hosting and SSL certificates coming up for renewal within a month.
    if (leads || roles.includes("WEB_DEVELOPER")) {
      const soon = new Date(today.getTime() + 30 * 86_400_000);
      const sites = await prisma.clientWebsite.findMany({ where: { clientId: client.id } });
      for (const site of sites) {
        for (const [what, date] of [["Domain", site.domainExpiry], ["Hosting", site.hostingExpiry], ["SSL certificate", site.sslExpiry]] as const) {
          if (date && date <= soon) {
            reminders.push({ title: `${what} renewal: ${site.domain}`, detail: `${client.name} · ${formatDate(date)}`, link: `/clients/${client.id}/web`, overdue: date < today });
          }
        }
      }
    }

    if (strategist || leads) {
      const missed = await prisma.socialPost.findMany({
        where: { clientId: client.id, status: { notIn: ["PUBLISHED", "REJECTED"] }, scheduledFor: { lt: today, gte: since } },
        orderBy: { scheduledFor: "desc" },
        take: 5,
      });
      for (const p of missed) {
        reminders.push({ title: `Missed post: ${p.title}`, detail: `${client.name} · was due ${formatDate(p.scheduledFor)}`, link: `/content/${p.id}`, overdue: true });
      }
    }

    if (strategist && has("SOCIAL_MEDIA") && day >= CALENDAR_NOTICE_DAY) {
      const { start, end } = monthRange(nextMonth);
      const posts = await prisma.socialPost.findMany({ where: { clientId: client.id, status: { not: "REJECTED" }, scheduledFor: { gte: start, lt: end } }, select: { version: true } });
      const unsent = posts.filter((p) => p.version === 0).length;
      if (posts.length === 0 || unsent > 0) {
        const late = day >= CALENDAR_DUE_DAY;
        reminders.push({
          title: `${name(nextMonth)} calendar ${late ? "is overdue" : `due before the ${CALENDAR_DUE_DAY}th`}`,
          detail: `${client.name} · ${posts.length === 0 ? "no posts planned yet" : `${unsent} not yet sent to the client`}`,
          link: `/content?client=${client.id}&month=${nextMonth}`,
          overdue: late,
        });
      }
    }

    const areas = [
      ...(strategist && has("SOCIAL_MEDIA") ? ["SOCIAL"] : []),
      ...(adsManager && has("ADS") ? ["ADS"] : []),
    ];
    for (const area of areas) {
      const shared = (cadence: string, periodStart: Date) =>
        prisma.clientReport.findFirst({ where: { clientId: client.id, area, cadence, periodStart, status: "SHARED" } });
      // Last week's report is due on Monday of this week.
      if (since < thisWeek && !(await shared("WEEKLY", lastWeek))) {
        reminders.push({
          title: `Weekly ${AREA_LABEL[area].toLowerCase()} report`,
          detail: `${client.name} · week of ${formatDate(lastWeek)}, due Monday`,
          link: `/client-reports/new?client=${client.id}`,
          overdue: today > thisWeek,
        });
      }
      const lastMonthStart = monthRange(lastMonth).start;
      if (since < monthRange(thisMonth).start && !(await shared("MONTHLY", lastMonthStart))) {
        reminders.push({
          title: `Monthly ${AREA_LABEL[area].toLowerCase()} report for ${name(lastMonth)}`,
          detail: `${client.name} · due by the ${MONTHLY_REPORT_DUE_DAY}th`,
          link: `/client-reports/new?client=${client.id}`,
          overdue: day > MONTHLY_REPORT_DUE_DAY,
        });
      }
    }
  }

  return reminders.sort((a, b) => Number(b.overdue) - Number(a.overdue));
}

/**
 * Once a day, the first visitor's page load sends each client team member a notification about
 * anything overdue. There is no background scheduler on this hosting.
 */
export async function sendDailyReminders() {
  const today = dateOnly();
  const claim = await prisma.companySettings.updateMany({
    where: { id: "singleton", OR: [{ lastReminderSweep: null }, { lastReminderSweep: { lt: today } }] },
    data: { lastReminderSweep: today },
  });
  if (claim.count === 0) return; // already done today

  const people = await prisma.employee.findMany({
    where: { status: { not: "EXITED" }, OR: [{ allocations: { some: {} } }, { ledClients: { some: {} } }] },
    select: { id: true },
  });
  for (const { id } of people) {
    const overdue = (await remindersFor(id)).filter((r) => r.overdue);
    if (overdue.length === 0) continue;
    await notify([id], {
      type: "REMINDER",
      title: `${overdue.length} overdue client ${overdue.length === 1 ? "item" : "items"}`,
      body: overdue.slice(0, 3).map((r) => r.title).join(" · "),
      link: "/dashboard",
    });
  }
}
