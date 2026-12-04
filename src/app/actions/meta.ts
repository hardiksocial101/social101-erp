"use server";

// Linking Meta accounts to clients, fetching their numbers, and making reports from them.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { requireModule } from "@/lib/access";
import { aiConfigured, aiErrorMessage, writeReportSummary } from "@/lib/ai";
import { record } from "@/lib/audit";
import { clientAccess } from "@/lib/client-access";
import { clientScope } from "@/lib/client-scope";
import { requireRole, verifySession } from "@/lib/dal";
import { metaReady } from "@/lib/meta/graph";
import { buildSnapshot, draftSummary, isEmpty, reportPeriod } from "@/lib/meta/report";
import { discoverAssets, syncAssets } from "@/lib/meta/sync";
import { contentSignOffIds, notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { periodFor } from "@/lib/report-periods";

type State = { error?: string; ok?: boolean; message?: string } | undefined;

const refresh = (clientId?: string) => {
  revalidatePath("/ads");
  revalidatePath("/ads/connect");
  if (clientId) revalidatePath(`/clients/${clientId}`, "layout");
};

/** Which client each ad account and Instagram account belongs to. Deciding that decides who sees its numbers, so admins only. */
export async function saveMetaLinks(_s: State, formData: FormData): Promise<State> {
  const session = await requireRole(["ADMIN"]);
  if (!metaReady()) return { error: "Add META_ACCESS_TOKEN in the hosting settings first." };
  // Names and ids are taken from Meta, not from the form.
  const { found, problems } = await discoverAssets();
  if (!found.length) return { error: problems[0] ?? "Meta didn't return any accounts." };
  const clients = new Map((await prisma.client.findMany({ select: { id: true, name: true } })).map((c) => [c.id, c.name]));
  const added: string[] = [];
  let changes = 0;
  for (const asset of found) {
    const chosen = formData.get(`link:${asset.kind}:${asset.externalId}`);
    if (chosen === null) continue; // not on the form
    const clientId = clients.has(String(chosen)) ? String(chosen) : null;
    const key = { kind_externalId: { kind: asset.kind, externalId: asset.externalId } };
    const existing = await prisma.metaAsset.findUnique({ where: key });
    if (!clientId) {
      if (!existing) continue;
      await prisma.metaAsset.delete({ where: key });
      await record(session, "SETTINGS", `Unlinked the Meta account ${asset.name} from ${clients.get(existing.clientId)}`);
    } else if (existing?.clientId === clientId) continue;
    else {
      const saved = await prisma.metaAsset.upsert({ where: key, update: { clientId }, create: { clientId, kind: asset.kind, externalId: asset.externalId, name: asset.name, currency: asset.currency ?? null } });
      added.push(saved.id);
      await record(session, "SETTINGS", `Linked the Meta account ${asset.name} to ${clients.get(clientId)}`);
    }
    changes++;
    refresh(existing?.clientId);
    refresh(clientId ?? undefined);
  }
  if (!changes) return { ok: true, message: "Nothing changed." };
  // The first fetch takes a while, so it runs after the answer is sent.
  after(async () => void (await syncAssets(added)));
  return { ok: true, message: added.length ? "Saved. Numbers for newly linked accounts are being fetched; give it a minute or two." : "Saved." };
}

export async function refreshClientMeta(clientId: string): Promise<State> {
  await requireModule("ads", "content");
  const a = await clientAccess(await verifySession(), clientId);
  if (!a?.canWork) return { error: "You aren't on this client's team." };
  const assets = await prisma.metaAsset.findMany({ where: { clientId }, select: { id: true } });
  if (!metaReady() || !assets.length) return { error: "Nothing is connected for this client yet." };
  const problems = await syncAssets(assets.map((x) => x.id));
  refresh(clientId);
  return problems.length ? { error: problems[0] } : { ok: true, message: "Up to date." };
}

export async function refreshAllMeta(): Promise<State> {
  const session = await requireModule("ads");
  if (!metaReady()) return { error: "Meta isn't connected yet." };
  const assets = await prisma.metaAsset.findMany({ where: { client: clientScope(session) }, select: { id: true } });
  if (!assets.length) return { error: "No Meta accounts are linked to your clients." };
  after(async () => void (await syncAssets(assets.map((x) => x.id))));
  return { ok: true, message: "Fetching. Reload in a minute or two." };
}

const ReportRequest = z.object({
  area: z.enum(["ADS", "SOCIAL"]),
  cadence: z.enum(["WEEKLY", "MONTHLY"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date in the week or month being reported."),
});

export async function createMetaReport(clientId: string, _s: State, formData: FormData): Promise<State> {
  const session = await requireModule("client-reports");
  const a = await clientAccess(session, clientId);
  if (!a?.canWork) return { error: "You aren't on this client's team." };
  const v = ReportRequest.safeParse(Object.fromEntries(["area", "cadence", "date"].map((k) => [k, formData.get(k)])));
  if (!v.success) return { error: v.error.issues[0]?.message ?? "Invalid input." };
  const { area, cadence, date } = v.data;
  if (!metaReady()) return { error: "Meta isn't connected yet." };
  const periodStart = periodFor(cadence, new Date(date));
  const period = reportPeriod(cadence, periodStart);
  if (!period) return { error: "That period hasn't got a full day in it yet." };
  if (period.beforeFrom < new Date(Date.now() - 400 * 86_400_000)) return { error: "That's too far back to report on." };
  const key = { clientId_cadence_area_periodStart: { clientId, cadence, area, periodStart } };
  if ((await prisma.clientReport.findUnique({ where: key }))?.status === "SHARED") return { error: "That report has already been shared with the client." };

  let built;
  try {
    built = await buildSnapshot(clientId, area, period);
  } catch (error) {
    console.error("Meta report failed:", error instanceof Error ? error.message : error);
    return { error: error instanceof Error && error.name === "Error" ? error.message : "Meta couldn't be read just now. Try again." };
  }
  if (!built.snapshot) return { error: built.problems[0] };
  if (isEmpty(built.snapshot)) return { error: area === "ADS" ? "No ad spend was found for this client in that period." : "No Instagram account is linked to this client." };

  let summary = draftSummary(built.snapshot, cadence);
  if (formData.get("ai") === "on" && aiConfigured()) {
    try {
      summary = await writeReportSummary(a.client.name, summary, JSON.stringify(built.snapshot.accounts).slice(0, 30_000));
    } catch (error) {
      return { error: `${aiErrorMessage(error)} Untick the AI summary to make the report without it.` };
    }
  }
  const data = { summary: summary.slice(0, 8000), data: JSON.stringify(built.snapshot), url: null, status: "REVIEW", reviewNote: null, createdById: session.employeeId };
  const report = await prisma.clientReport.upsert({ where: key, update: data, create: { ...key.clientId_cadence_area_periodStart, ...data } });
  await record(session, "CLIENT", `Made a Meta report for ${a.client.name}`);
  await notify(await contentSignOffIds(a.client), { type: "REPORT", title: `Report to review: ${a.client.name}`, link: `/client-reports/${report.id}` }, session.employeeId);
  revalidatePath("/client-reports");
  redirect(`/client-reports/${report.id}`);
}

/** The words above the figures can be improved by whoever made or reviews the report, until it is shared. */
export async function editReportSummary(reportId: string, _s: State, formData: FormData): Promise<State> {
  const session = await requireModule("client-reports");
  const report = await prisma.clientReport.findUnique({ where: { id: reportId } });
  const a = report && (await clientAccess(session, report.clientId));
  if (!report?.data || !a || !(a.canReview || (a.canWork && report.createdById === session.employeeId))) return { error: "You can't edit this report." };
  const summary = String(formData.get("summary") ?? "").trim();
  if (summary.length < 10 || summary.length > 8000) return { error: "Write between 10 and 8,000 characters." };
  const saved = await prisma.clientReport.updateMany({ where: { id: reportId, status: { in: ["REVIEW", "RETURNED"] } }, data: { summary, status: "REVIEW", reviewNote: null } });
  if (!saved.count) return { error: "This report has already been shared." };
  revalidatePath(`/client-reports/${reportId}`);
  revalidatePath("/client-reports");
  return { ok: true, message: "Saved." };
}
