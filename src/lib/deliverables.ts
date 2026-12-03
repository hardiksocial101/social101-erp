import "server-only";

import { monthRange } from "@/lib/content";
import { prisma } from "@/lib/prisma";

const FORMATS: Record<string, string[]> = { POST: ["POST", "CAROUSEL"], REEL: ["REEL"], STORY: ["STORY"], VIDEO: ["VIDEO"] };

/**
 * Promised against delivered for one month. Content counts once it is approved or published; shoots
 * once completed; everything else is counted by hand.
 */
export async function deliverableProgress(month: string, clientId?: string) {
  const { start, end } = monthRange(month);
  const where = clientId ? { clientId } : {};
  const [targets, posts, shoots] = await Promise.all([
    prisma.deliverableTarget.findMany({
      where: { ...where, client: { status: "ACTIVE" } },
      include: { entries: { where: { month } }, client: { select: { id: true, name: true } } },
      orderBy: [{ client: { name: "asc" } }, { name: "asc" }],
    }),
    prisma.socialPost.findMany({
      where: { ...where, status: { in: ["APPROVED", "PUBLISHED"] }, scheduledFor: { gte: start, lt: end } },
      select: { clientId: true, format: true },
    }),
    prisma.shoot.findMany({ where: { ...where, status: "COMPLETED", date: { gte: start, lt: end } }, select: { clientId: true } }),
  ]);

  return targets.map((t) => {
    const done =
      t.kind === "MANUAL"
        ? (t.entries[0]?.done ?? 0)
        : t.kind === "SHOOT"
          ? shoots.filter((s) => s.clientId === t.clientId).length
          : posts.filter((p) => p.clientId === t.clientId && FORMATS[t.kind]?.includes(p.format)).length;
    return { id: t.id, clientId: t.clientId, clientName: t.client.name, name: t.name, kind: t.kind, monthly: t.monthly, done };
  });
}

export type Progress = Awaited<ReturnType<typeof deliverableProgress>>;
