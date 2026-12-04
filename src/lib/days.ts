import "server-only";

import { clientScope } from "@/lib/client-scope";
import { isMonthKey, monthRange } from "@/lib/content";
import { dateOnly } from "@/lib/date";
import { DAYS_LIST_VERSION, KIND_NAME, SECTOR_LABEL, sectorsForIndustry, standardDays, suits } from "@/lib/festivals";
import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/session";
import { getSettings } from "@/lib/settings";

/** Adds any missing standard days, and fills in sectors and ideas on ones that lack them. */
export async function addStandardDays() {
  const days = standardDays();
  const have = new Map((await prisma.festival.findMany()).map((f) => [`${f.date.getTime()}|${f.name}`, f]));
  const missing = days.filter((d) => !have.has(`${d.date.getTime()}|${d.name}`));
  for (const d of days) {
    const row = have.get(`${d.date.getTime()}|${d.name}`);
    if (row && !row.sectors) await prisma.festival.update({ where: { id: row.id }, data: { sectors: d.sectors, note: row.note ?? d.note } });
  }
  if (missing.length) await prisma.festival.createMany({ data: missing });
}

/** Loads the standard list the first time it is needed. Days removed afterwards stay removed. */
export async function ensureDaysList() {
  if ((await getSettings()).daysListVersion >= DAYS_LIST_VERSION) return;
  // Claimed first so two people opening the page together don't both load it.
  const claimed = await prisma.companySettings.updateMany({ where: { id: "singleton", daysListVersion: { lt: DAYS_LIST_VERSION } }, data: { daysListVersion: DAYS_LIST_VERSION } });
  if (!claimed.count) return;
  try {
    await addStandardDays();
  } catch (error) {
    await prisma.companySettings.update({ where: { id: "singleton" }, data: { daysListVersion: 0 } });
    throw error;
  }
}

export type DayFilter = { month?: string; kind?: string; sector?: string; client?: string; q?: string; all?: string };

/**
 * The list as filtered on screen and in the download. With a client chosen, days are narrowed to the
 * ones that suit their industry unless a sector is picked or everything is asked for.
 */
export async function filteredDays(filter: DayFilter, who: Pick<SessionPayload, "role" | "employeeId">) {
  await ensureDaysList();
  const today = dateOnly();
  const range = isMonthKey(filter.month) ? monthRange(filter.month) : { start: today, end: new Date(today.getTime() + 60 * 86_400_000) };
  const q = filter.q?.trim().slice(0, 80);
  const client = filter.client ? await prisma.client.findFirst({ where: { id: filter.client, AND: [clientScope(who)] }, select: { id: true, name: true, industry: true } }) : null;
  const industry = client ? sectorsForIndustry(client.industry) : [];
  const narrow = filter.sector && SECTOR_LABEL[filter.sector] ? [filter.sector] : filter.all ? [] : industry;
  const days = (
    await prisma.festival.findMany({
      // A search looks across everything still to come, not just the period on screen.
      where: {
        date: q ? { gte: today } : { gte: range.start, lt: range.end },
        ...(q && { OR: [{ name: { contains: q } }, { note: { contains: q } }] }),
        ...(filter.kind && KIND_NAME[filter.kind] && { kind: filter.kind }),
      },
      orderBy: [{ date: "asc" }, { name: "asc" }],
    })
  ).filter((d) => !narrow.length || suits(d, narrow));
  return { days, client, industry, narrow };
}
