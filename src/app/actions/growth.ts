"use server";

// Brand kits, websites, SEO and ad campaigns. Anyone on the client's team may keep these up to date.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireModule } from "@/lib/access";
import { clientAccess } from "@/lib/client-access";
import { verifySession } from "@/lib/dal";
import { dateOnly } from "@/lib/date";
import { sniffDocumentType } from "@/lib/documents";
import { field, readForm, toDate } from "@/lib/forms";
import { sniffImageType } from "@/lib/images";
import { prisma } from "@/lib/prisma";

type State = { error?: string; ok?: boolean; message?: string } | undefined;

const DENIED = "Only this client's team and managers can change this.";

async function canWork(clientId: string) {
  return Boolean((await clientAccess(await verifySession(), clientId))?.canWork);
}

const refresh = (clientId: string) => {
  revalidatePath(`/clients/${clientId}`, "layout");
  revalidatePath("/ads");
};

export async function saveBrandKit(clientId: string, _s: State, formData: FormData): Promise<State> {
  await requireModule("clients");
  if (!(await canWork(clientId))) return { error: DENIED };
  const v = readForm({ colors: field.text(2000), fonts: field.text(1000), voice: field.text(4000), dos: field.text(4000), donts: field.text(4000), guidelines: field.text(8000), assetsUrl: field.link }, formData);
  if (!v.ok) return { error: v.error };
  const data = Object.fromEntries(Object.entries(v.data).map(([k, value]) => [k, value || null]));
  await prisma.brandKit.upsert({ where: { clientId }, update: data, create: { clientId, ...data } });
  refresh(clientId);
  return { ok: true };
}

export async function addBrandAsset(clientId: string, _s: State, formData: FormData): Promise<State> {
  await requireModule("clients");
  if (!(await canWork(clientId))) return { error: DENIED };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file." };
  if (file.size > 4 * 1024 * 1024) return { error: "Files must be 4 MB or smaller. Keep large ones in Drive." };
  const data = new Uint8Array(await file.arrayBuffer());
  const mimeType = sniffImageType(data) ?? sniffDocumentType(data, file.name);
  if (!mimeType) return { error: "Upload an image, PDF or Office file. (SVG isn't accepted.)" };
  const name = String(formData.get("name") ?? "").trim().slice(0, 120) || file.name.slice(0, 120);
  await prisma.brandAsset.create({ data: { clientId, name, mimeType, size: data.byteLength, data } });
  refresh(clientId);
  return { ok: true, message: "Uploaded." };
}

async function saveWebsite(clientId: string, id: string | null, formData: FormData): Promise<State> {
  if (!(await canWork(clientId))) return { error: DENIED };
  const v = readForm(
    { domain: field.required(190, "Enter the domain."), platform: field.text(100), registrar: field.text(100), hosting: field.text(100), domainExpiry: field.optionalDate, hostingExpiry: field.optionalDate, sslExpiry: field.optionalDate, notes: field.text(4000) },
    formData
  );
  if (!v.ok) return { error: v.error };
  const { domainExpiry, hostingExpiry, sslExpiry, domain, ...rest } = v.data;
  const dates = { domainExpiry: toDate(domainExpiry), hostingExpiry: toDate(hostingExpiry), sslExpiry: toDate(sslExpiry) };
  const details = { ...Object.fromEntries(Object.entries(rest).map(([k, value]) => [k, value || null])), ...dates };
  if (id) await prisma.clientWebsite.updateMany({ where: { id, clientId }, data: { domain, ...details } });
  else await prisma.clientWebsite.create({ data: { clientId, domain, ...details } });
  refresh(clientId);
  return { ok: true };
}

export async function addWebsite(clientId: string, _s: State, formData: FormData) {
  await requireModule("clients");
  return saveWebsite(clientId, null, formData);
}

export async function updateWebsite(clientId: string, websiteId: string, _s: State, formData: FormData) {
  await requireModule("clients");
  return saveWebsite(clientId, websiteId, formData);
}

export async function addKeyword(clientId: string, _s: State, formData: FormData): Promise<State> {
  await requireModule("clients");
  if (!(await canWork(clientId))) return { error: DENIED };
  const v = readForm({ keyword: field.required(190, "Enter the keyword."), targetUrl: field.link, goalRank: z.union([z.literal(""), z.coerce.number().int().min(1).max(100)]) }, formData);
  if (!v.ok) return { error: v.error };
  await prisma.seoKeyword.create({ data: { clientId, keyword: v.data.keyword, targetUrl: v.data.targetUrl || null, goalRank: v.data.goalRank || null } });
  refresh(clientId);
  return { ok: true };
}

export async function recordRank(clientId: string, _s: State, formData: FormData): Promise<State> {
  await requireModule("clients");
  if (!(await canWork(clientId))) return { error: DENIED };
  const v = readForm({ keywordId: field.required(40, "Choose a keyword."), date: field.date, position: z.coerce.number().int("Use a whole number.").min(1, "Position starts at 1.").max(200) }, formData);
  if (!v.ok) return { error: v.error };
  if (!(await prisma.seoKeyword.findFirst({ where: { id: v.data.keywordId, clientId } }))) return { error: "Keyword not found." };
  const key = { keywordId: v.data.keywordId, date: new Date(v.data.date) };
  await prisma.seoRank.upsert({ where: { keywordId_date: key }, update: { position: v.data.position }, create: { ...key, position: v.data.position } });
  refresh(clientId);
  return { ok: true };
}

export async function addSeoItem(clientId: string, _s: State, formData: FormData): Promise<State> {
  await requireModule("clients");
  if (!(await canWork(clientId))) return { error: DENIED };
  const v = readForm({ title: field.required(190, "Describe the work."), type: z.enum(["ON_PAGE", "TECHNICAL", "BACKLINK", "BLOG", "OTHER"]), url: field.link }, formData);
  if (!v.ok) return { error: v.error };
  await prisma.seoItem.create({ data: { clientId, month: dateOnly().toISOString().slice(0, 7), title: v.data.title, type: v.data.type, url: v.data.url || null } });
  refresh(clientId);
  return { ok: true };
}

export async function moveSeoItem(clientId: string, itemId: string, status: "TODO" | "DOING" | "DONE") {
  await requireModule("clients");
  if (!(await canWork(clientId)) || !["TODO", "DOING", "DONE"].includes(status)) return;
  await prisma.seoItem.updateMany({ where: { id: itemId, clientId }, data: { status } });
  refresh(clientId);
}

export async function addCampaign(clientId: string, _s: State, formData: FormData): Promise<State> {
  await requireModule("ads");
  if (!(await canWork(clientId))) return { error: DENIED };
  const v = readForm({ name: field.required(150, "Name the campaign."), platform: z.enum(["META", "GOOGLE", "OTHER"]), objective: field.text(500), startDate: field.date, endDate: field.date, budget: field.money }, formData);
  if (!v.ok) return { error: v.error };
  if (v.data.endDate < v.data.startDate) return { error: "The end date is before the start date." };
  await prisma.adCampaign.create({
    data: { clientId, name: v.data.name, platform: v.data.platform, objective: v.data.objective || null, startDate: new Date(v.data.startDate), endDate: new Date(v.data.endDate), budget: v.data.budget, status: "LIVE" },
  });
  refresh(clientId);
  return { ok: true };
}

export async function addAdResult(clientId: string, _s: State, formData: FormData): Promise<State> {
  await requireModule("ads");
  if (!(await canWork(clientId))) return { error: DENIED };
  const v = readForm({ campaignId: field.required(40, "Choose a campaign."), date: field.date, spend: field.money, impressions: field.count, clicks: field.count, leads: field.count }, formData);
  if (!v.ok) return { error: v.error };
  const { campaignId, date, ...numbers } = v.data;
  if (!(await prisma.adCampaign.findFirst({ where: { id: campaignId, clientId } }))) return { error: "Campaign not found." };
  const key = { campaignId, date: new Date(date) };
  await prisma.adResult.upsert({ where: { campaignId_date: key }, update: numbers, create: { ...key, ...numbers } });
  refresh(clientId);
  return { ok: true, message: "Saved. Entering the same date again replaces it." };
}

export async function setCampaignStatus(clientId: string, campaignId: string, status: "LIVE" | "PAUSED" | "ENDED") {
  await requireModule("ads");
  if (!(await canWork(clientId)) || !["LIVE", "PAUSED", "ENDED"].includes(status)) return;
  await prisma.adCampaign.updateMany({ where: { id: campaignId, clientId }, data: { status } });
  refresh(clientId);
}
