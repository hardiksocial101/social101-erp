import "server-only";

import { monthKey, monthRange } from "@/lib/content";
import { dateOnly } from "@/lib/date";
import { deliverableProgress } from "@/lib/deliverables";
import { prisma } from "@/lib/prisma";

const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : null);
const IST = 5.5 * 3600_000;

export type Metric = { label: string; value: number | null; kind: "percent" | "money" | "count" | "rating"; hint: string };

/** Social101's own numbers for one month, worked out from what is already in the system. */
export async function companyMetrics(month: string, includeMoney: boolean, includeLeads: boolean): Promise<Metric[]> {
  const { start, end } = monthRange(month);
  const today = dateOnly();
  const instants = { gte: new Date(start.getTime() - IST), lt: new Date(end.getTime() - IST) };

  const [deliverables, ratings, tasks, attendance, posts, raised, resolved, invoices, payments, clients, ideas] = await Promise.all([
    deliverableProgress(month),
    prisma.clientRating.findMany({ where: { weekStart: { gte: start, lt: end } }, select: { overall: true } }),
    prisma.task.findMany({ where: { dueDate: { gte: start, lt: end < today ? end : today } }, select: { dueDate: true, completedAt: true } }),
    prisma.attendanceRecord.findMany({ where: { date: { gte: start, lt: end }, status: { in: ["PRESENT", "WFH", "HALF_DAY", "ABSENT"] } }, select: { status: true } }),
    prisma.socialPost.findMany({ where: { approvedAt: instants }, select: { revisionsUsed: true } }),
    prisma.ticket.count({ where: { clientId: { not: null }, createdAt: instants } }),
    prisma.ticket.count({ where: { clientId: { not: null }, status: "RESOLVED", updatedAt: instants } }),
    includeMoney ? prisma.clientInvoice.aggregate({ _sum: { amount: true }, where: { date: { gte: start, lt: end } } }) : null,
    includeMoney ? prisma.clientPayment.aggregate({ _sum: { amount: true }, where: { date: { gte: start, lt: end } } }) : null,
    prisma.client.findMany({ where: { status: "ACTIVE" }, select: { monthlyFee: true } }),
    prisma.idea.count({ where: { createdAt: instants } }),
  ]);

  const promised = deliverables.reduce((s, d) => s + d.monthly, 0);
  const delivered = deliverables.reduce((s, d) => s + Math.min(d.done, d.monthly), 0);
  const onTime = tasks.filter((t) => t.completedAt && dateOnly(t.completedAt) <= t.dueDate!).length;

  const metrics: Metric[] = [
    { label: "Deliverables completed", value: percent(delivered, promised), kind: "percent", hint: `${delivered} of ${promised} promised` },
    { label: "Tasks finished on time", value: percent(onTime, tasks.length), kind: "percent", hint: `${onTime} of ${tasks.length} that came due` },
    { label: "Approved without changes", value: percent(posts.filter((p) => p.revisionsUsed === 0).length, posts.length), kind: "percent", hint: `${posts.length} posts approved` },
    { label: "Client rating", value: ratings.length ? Math.round((ratings.reduce((s, r) => s + r.overall, 0) / ratings.length) * 10) / 10 : null, kind: "rating", hint: `${ratings.length} weekly ratings` },
    { label: "Attendance", value: percent(attendance.filter((a) => a.status !== "ABSENT").length, attendance.length), kind: "percent", hint: "Present days out of expected days" },
    { label: "Client issues raised", value: raised, kind: "count", hint: `${resolved} resolved in the month` },
    { label: "Ideas added", value: ideas, kind: "count", hint: "On the ideaboard" },
  ];
  if (includeLeads) {
    const [leadsIn, leadsWon] = await Promise.all([
      prisma.lead.count({ where: { duplicateOfId: null, isTest: false, createdAt: instants } }),
      prisma.lead.count({ where: { duplicateOfId: null, isTest: false, wonAt: instants } }),
    ]);
    metrics.push({ label: "New leads", value: leadsIn, kind: "count", hint: `${leadsWon} won in the month` });
  }
  if (includeMoney) {
    metrics.push(
      { label: "Billed", value: invoices?._sum.amount ?? 0, kind: "money", hint: "Invoices dated this month" },
      { label: "Collected", value: payments?._sum.amount ?? 0, kind: "money", hint: "Payments received this month" }
    );
    // The client list isn't kept month by month, so these two only describe today.
    if (month === monthKey(today)) {
      metrics.push(
        { label: "Active clients", value: clients.length, kind: "count", hint: "Today" },
        { label: "Monthly retainers", value: clients.reduce((s, c) => s + (c.monthlyFee ?? 0), 0), kind: "money", hint: "Agreed fees of active clients" }
      );
    }
  }
  return metrics;
}

export function formatMetric(m: Metric) {
  if (m.value === null) return "—";
  if (m.kind === "percent") return `${m.value}%`;
  if (m.kind === "money") return `₹${Math.round(m.value).toLocaleString("en-IN")}`;
  if (m.kind === "rating") return `${m.value} / 5`;
  return m.value.toLocaleString("en-IN");
}
