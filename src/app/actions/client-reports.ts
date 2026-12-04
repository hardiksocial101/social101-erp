"use server";

// Weekly and monthly client reports: written by the team, approved by the team leader, then shared.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireModule } from "@/lib/access";
import { isWebAddress, ReportArea } from "@/lib/agency";
import { clientAccess } from "@/lib/client-access";
import { contentSignOffIds, notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { periodFor } from "@/lib/report-periods";

export type ReportState = { error?: string; ok?: boolean } | undefined;

const ReportSchema = z.object({
  clientId: z.string().min(1, "Choose a client."),
  cadence: z.enum(["WEEKLY", "MONTHLY"]),
  area: z.enum(ReportArea),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date in the week or month being reported."),
  summary: z.string().trim().min(10, "Write a short summary of results.").max(8000),
  url: z.string().trim().max(1000).refine(isWebAddress, "Links must start with https://"),
});

export async function submitClientReport(_state: ReportState, formData: FormData): Promise<ReportState> {
  const session = await requireModule("client-reports");
  const v = ReportSchema.safeParse(Object.fromEntries(["clientId", "cadence", "area", "date", "summary", "url"].map((k) => [k, formData.get(k) ?? ""])));
  if (!v.success) return { error: v.error.issues[0]?.message ?? "Invalid input." };
  const { date, url, clientId, cadence, area, summary } = v.data;
  const a = await clientAccess(session, clientId);
  if (!a?.canWork) return { error: "You aren't on this client's team." };

  const key = { clientId_cadence_area_periodStart: { clientId, cadence, area, periodStart: periodFor(cadence, new Date(date)) } };
  const existing = await prisma.clientReport.findUnique({ where: key });
  if (existing?.status === "SHARED") return { error: "That report has already been shared with the client." };
  const data = { summary, url: url || null, status: "REVIEW", reviewNote: null, createdById: session.employeeId };
  const report = await prisma.clientReport.upsert({ where: key, update: data, create: { ...key.clientId_cadence_area_periodStart, ...data } });
  await notify(await contentSignOffIds(a.client), { type: "REPORT", title: `Report to review: ${a.client.name}`, link: `/client-reports/${report.id}` }, session.employeeId);
  revalidatePath("/client-reports");
  redirect(`/client-reports/${report.id}`);
}

export async function reviewReport(reportId: string, _state: ReportState, formData: FormData): Promise<ReportState> {
  const session = await requireModule("client-reports");
  const report = await prisma.clientReport.findUnique({ where: { id: reportId } });
  const a = report && (await clientAccess(session, report.clientId));
  if (!report || !a?.canReview) return { error: "Only the team leader or a manager can review reports." };
  const share = formData.get("decision") === "share";
  const note = String(formData.get("note") ?? "").trim().slice(0, 2000);
  if (!share && !note) return { error: "Say what needs changing." };
  const moved = await prisma.clientReport.updateMany({
    where: { id: reportId, status: "REVIEW" },
    data: share ? { status: "SHARED", sharedAt: new Date(), reviewNote: null } : { status: "RETURNED", reviewNote: note },
  });
  if (moved.count === 0) return { error: "This report is no longer waiting for review." };
  await notify([report.createdById], { type: "REPORT", title: `${share ? "Report shared" : "Report returned"}: ${a.client.name}`, body: note || undefined, link: `/client-reports/${reportId}` }, session.employeeId);
  revalidatePath(`/client-reports/${reportId}`);
  revalidatePath("/client-reports");
  return { ok: true };
}
