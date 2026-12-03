import "server-only";

import { prisma } from "@/lib/prisma";

/** What was done for a client between two dates, shown against an invoice. */
export async function workReport(clientId: string, start: Date, end: Date) {
  const until = new Date(end.getTime() + 86_400_000);
  const within = { gte: start, lt: until };
  const months: string[] = [];
  for (let d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1)); d <= end; d.setUTCMonth(d.getUTCMonth() + 1)) {
    months.push(d.toISOString().slice(0, 7));
  }
  const [posts, shoots, reports, creatives, seo, spend] = await Promise.all([
    prisma.socialPost.findMany({ where: { clientId, status: { in: ["APPROVED", "PUBLISHED"] }, scheduledFor: within }, select: { title: true, format: true, scheduledFor: true, publishedUrl: true }, orderBy: { scheduledFor: "asc" } }),
    prisma.shoot.findMany({ where: { clientId, status: "COMPLETED", date: within }, select: { title: true, date: true } }),
    prisma.clientReport.findMany({ where: { clientId, status: "SHARED", periodStart: within }, select: { cadence: true, area: true, periodStart: true } }),
    prisma.workRequest.findMany({ where: { clientId, status: "APPROVED", dueDate: within }, select: { title: true, type: true } }),
    prisma.seoItem.findMany({ where: { clientId, status: "DONE", month: { in: months } }, select: { title: true } }),
    prisma.adResult.aggregate({ where: { campaign: { clientId }, date: within }, _sum: { spend: true, leads: true, clicks: true } }),
  ]);
  return { posts, shoots, reports, creatives, seo, ads: spend._sum };
}
