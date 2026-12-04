"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Service } from "@/lib/agency";
import { fetchMetaDetails } from "@/lib/ad-leads";
import { parseCsv } from "@/lib/billing";
import { seesAllLeads, workableLead } from "@/lib/crm";
import { CONTACT_KINDS, SOURCES, STAGE_LABEL, STAGES } from "@/lib/crm-shared";
import { requireRole, verifySession } from "@/lib/dal";
import { dateOnly } from "@/lib/date";
import { field, readForm } from "@/lib/forms";
import { fromIstInput } from "@/lib/ist";
import { websiteEnquiry } from "@/lib/lead-intake";
import { defaultOwner, openMatch, tidy } from "@/lib/leads";
import { notify } from "@/lib/notify";
import { canManageClients } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

export type CrmState = { error?: string; ok?: boolean; message?: string } | undefined;

const refresh = (id?: string) => {
  revalidatePath("/crm", "layout");
  if (id) revalidatePath(`/crm/${id}`);
  revalidatePath("/dashboard");
};

const chosenServices = (formData: FormData) => {
  const list = formData.getAll("services").map(String).filter((s) => (Service as readonly string[]).includes(s));
  return list.length ? `,${list.join(",")},` : null;
};

/** The public enquiry form. */
export async function publicEnquiry(_s: CrmState, formData: FormData): Promise<CrmState> {
  const result = await websiteEnquiry((key) => formData.get(key), formData.getAll("services").map(String));
  return "error" in result ? { error: result.error } : { ok: true };
}

const LeadSchema = {
  name: field.required(150, "Who is it?"),
  company: field.text(150),
  phone: field.text(40),
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email.").max(150)]),
  city: field.text(100),
  budget: field.text(100),
  value: field.text(20),
  message: field.text(5000),
  source: z.enum(SOURCES),
};

function parseLead(formData: FormData) {
  const v = readForm(LeadSchema, formData);
  if (!v.ok) return { error: v.error } as const;
  if (!v.data.phone && !v.data.email) return { error: "Add a phone number or an email." } as const;
  const value = v.data.value ? Number(v.data.value) : null;
  if (value !== null && !(value >= 0 && value <= 1e10)) return { error: "Enter a valid value." } as const;
  const clean = tidy(v.data);
  // Only the fields on the form: where an ad lead came from is never overwritten by an edit.
  const { name, company, phone, phoneKey, email, city, budget, message, source } = clean;
  return { data: { name, company, phone, phoneKey, email, city, budget, message, source, value, services: chosenServices(formData) } } as const;
}

export async function saveLead(leadId: string | null, _s: CrmState, formData: FormData): Promise<CrmState> {
  const session = await verifySession();
  const parsed = parseLead(formData);
  if ("error" in parsed) return { error: parsed.error };
  const { data } = parsed;
  if (leadId) {
    if (!(await workableLead(session, leadId))) return { error: "Lead not found." };
    await prisma.lead.update({ where: { id: leadId }, data });
    refresh(leadId);
    return { ok: true, message: "Saved." };
  }
  const repeat = await openMatch(data);
  if (repeat) return { error: `${repeat.name} is already in the pipeline with that phone or email.` };
  const sales = await seesAllLeads(session);
  const ownerId = sales ? session.employeeId : await defaultOwner();
  const lead = await prisma.lead.create({ data: { ...data, ownerId, activities: { create: { kind: "NOTE", body: "Added by hand", byId: session.employeeId } } } });
  if (!sales) {
    const to = ownerId ? [ownerId] : (await prisma.employee.findMany({ where: { OR: [{ jobRole: "SALES" }, { user: { role: "ADMIN" } }] }, select: { id: true } })).map((p) => p.id);
    await notify(to, { type: "LEAD", title: `${session.name} passed on a lead: ${lead.name}`, link: `/crm/${lead.id}` }, session.employeeId);
    refresh();
    return { ok: true, message: "Thank you. It has been passed to sales." };
  }
  redirect(`/crm/${lead.id}`);
}

export async function setStage(leadId: string, _s: CrmState, formData: FormData): Promise<CrmState> {
  const session = await verifySession();
  const lead = await workableLead(session, leadId);
  if (!lead) return { error: "Lead not found." };
  const v = readForm({ stage: z.enum(STAGES), lostReason: field.text(500) }, formData);
  if (!v.ok) return { error: v.error };
  const { stage, lostReason } = v.data;
  if (stage === lead.stage) return { ok: true, message: "No change." };
  if (stage === "LOST" && !lostReason) return { error: "Say why it was lost." };
  const now = new Date();
  await prisma.lead.update({
    where: { id: leadId },
    data: {
      stage,
      lastActivityAt: now,
      wonAt: stage === "WON" ? now : null,
      lostAt: stage === "LOST" ? now : null,
      lostReason: stage === "LOST" ? lostReason : null,
      ...(!lead.firstContactedAt && stage !== "NEW" && stage !== "LOST" && { firstContactedAt: now }),
      ...((stage === "WON" || stage === "LOST") && { nextFollowUpAt: null }),
      activities: { create: { kind: "STAGE", body: `${STAGE_LABEL[lead.stage]} → ${STAGE_LABEL[stage]}${stage === "LOST" ? `: ${lostReason}` : ""}`, byId: session.employeeId } },
    },
  });
  refresh(leadId);
  return { ok: true, message: "Moved." };
}

export async function logActivity(leadId: string, _s: CrmState, formData: FormData): Promise<CrmState> {
  const session = await verifySession();
  const lead = await workableLead(session, leadId);
  if (!lead) return { error: "Lead not found." };
  const v = readForm({ kind: z.enum(["NOTE", "CALL", "WHATSAPP", "EMAIL", "MEETING"]), body: field.text(5000), followUp: field.text(20) }, formData);
  if (!v.ok) return { error: v.error };
  const followUp = v.data.followUp ? fromIstInput(v.data.followUp) : null;
  if (v.data.followUp && !followUp) return { error: "Pick a follow-up time." };
  if (!v.data.body && !followUp) return { error: "Write what happened, or set a follow-up." };
  const now = new Date();
  const contact = CONTACT_KINDS.includes(v.data.kind) && Boolean(v.data.body);
  await prisma.lead.update({
    where: { id: leadId },
    data: {
      lastActivityAt: now,
      ...(contact && !lead.firstContactedAt && { firstContactedAt: now }),
      ...(contact && lead.stage === "NEW" && { stage: "CONTACTED" }),
      ...(followUp && { nextFollowUpAt: followUp, followUpAlertedAt: null }),
      // Getting in touch settles whatever follow-up was already due.
      ...(contact && !followUp && lead.nextFollowUpAt && lead.nextFollowUpAt <= now && { nextFollowUpAt: null }),
      ...(v.data.body && { activities: { create: { kind: v.data.kind, body: v.data.body, byId: session.employeeId } } }),
    },
  });
  refresh(leadId);
  return { ok: true, message: "Saved." };
}

export async function assignLead(leadId: string, formData: FormData) {
  const session = await verifySession();
  const lead = await workableLead(session, leadId);
  if (!lead || !(await seesAllLeads(session))) return;
  const wanted = String(formData.get("ownerId") ?? "");
  const owner = wanted ? await prisma.employee.findFirst({ where: { id: wanted, status: { not: "EXITED" } } }) : null;
  if ((owner?.id ?? null) === lead.ownerId) return;
  await prisma.lead.update({ where: { id: leadId }, data: { ownerId: owner?.id ?? null, activities: { create: { kind: "STAGE", body: owner ? `Given to ${owner.firstName} ${owner.lastName}` : "Left unassigned", byId: session.employeeId } } } });
  if (owner) await notify([owner.id], { type: "LEAD", title: `Lead for you: ${lead.name}`, body: lead.phone ?? undefined, link: `/crm/${leadId}` }, session.employeeId);
  refresh(leadId);
}

/** Turns a won lead into a client, carrying over what's already known, and opens onboarding. */
export async function convertLead(leadId: string) {
  const session = await verifySession();
  const lead = await workableLead(session, leadId);
  if (!lead || lead.stage !== "WON" || lead.clientId || !canManageClients(session.role)) return;
  const services = (lead.services ?? "").split(",").filter(Boolean);
  const client = await prisma.$transaction(async (tx) => {
    const created = await tx.client.create({
      data: {
        name: lead.company || lead.name,
        startDate: dateOnly(),
        brief: lead.message,
        contacts: { create: { name: lead.name, phone: lead.phone, email: lead.email, isPrimary: true } },
        services: { create: services.map((service) => ({ service })) },
      },
    });
    const claimed = await tx.lead.updateMany({ where: { id: leadId, clientId: null }, data: { clientId: created.id } });
    if (!claimed.count) throw new Error("already converted");
    return created;
  });
  refresh(leadId);
  redirect(`/clients/${client.id}/onboarding`);
}

export async function retryMetaLead(leadId: string): Promise<CrmState> {
  const session = await verifySession();
  if (!(await workableLead(session, leadId))) return { error: "Lead not found." };
  const problem = await fetchMetaDetails(leadId);
  refresh(leadId);
  return problem ? { error: `Meta didn't give the answers: ${problem.slice(0, 200)}` } : { ok: true, message: "Answers fetched." };
}

/** For spam and test entries. */
export async function deleteLead(leadId: string) {
  await requireRole(["ADMIN"]);
  await prisma.lead.deleteMany({ where: { OR: [{ id: leadId }, { duplicateOfId: leadId }] } });
  refresh();
  redirect("/crm");
}

export async function saveSpend(_s: CrmState, formData: FormData): Promise<CrmState> {
  const session = await verifySession();
  if (!(await seesAllLeads(session))) return { error: "Only sales and managers can record spend." };
  const v = readForm({ month: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/, "Pick a month."), source: z.enum(SOURCES), amount: field.money }, formData);
  if (!v.ok) return { error: v.error };
  const key = { month: v.data.month, source: v.data.source };
  if (v.data.amount === 0) await prisma.marketingSpend.deleteMany({ where: key });
  else await prisma.marketingSpend.upsert({ where: { month_source: key }, update: { amount: v.data.amount }, create: { ...key, amount: v.data.amount } });
  revalidatePath("/crm/reports");
  return { ok: true, message: "Saved." };
}

export async function setDefaultLeadOwner(formData: FormData) {
  await requireRole(["ADMIN"]);
  const wanted = String(formData.get("ownerId") ?? "");
  const owner = wanted ? await prisma.employee.findFirst({ where: { id: wanted, status: { not: "EXITED" } } }) : null;
  await getSettings();
  await prisma.companySettings.update({ where: { id: "singleton" }, data: { leadOwnerId: owner?.id ?? null } });
  revalidatePath("/crm/connect");
}

const COLUMNS: Record<string, string[]> = {
  name: ["name", "full name", "contact", "contact name"],
  phone: ["phone", "mobile", "phone number", "contact number"],
  email: ["email", "email address"],
  company: ["company", "business", "company name", "brand"],
  city: ["city", "location"],
  message: ["notes", "note", "message", "requirement"],
};

export async function importLeads(_s: CrmState, formData: FormData): Promise<CrmState> {
  const session = await verifySession();
  if (!(await seesAllLeads(session))) return { error: "Only sales and managers can import leads." };
  const file = formData.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Choose a CSV file." };
  if (file.size > 1024 * 1024) return { error: "The file must be 1 MB or smaller." };
  const [head, ...rows] = parseCsv(await file.text()).filter((r) => r.some(Boolean));
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([key, names]) => [key, (head ?? []).findIndex((h) => names.includes(h.toLowerCase()))]));
  if (at.name < 0 || (at.phone < 0 && at.email < 0)) return { error: "The first row needs column names: Name, and Phone or Email." };
  if (rows.length > 1000) return { error: "Import up to 1,000 rows at a time." };
  const ownerId = await defaultOwner();
  let added = 0;
  let skipped = 0;
  for (const row of rows) {
    const get = (key: string) => (at[key] >= 0 ? (row[at[key]] ?? "") : "");
    const data = tidy({ name: get("name"), phone: get("phone"), email: get("email"), company: get("company"), city: get("city"), message: get("message"), source: "IMPORT" });
    if (!get("name") || (!data.phone && !data.email) || (await openMatch(data))) {
      skipped++;
      continue;
    }
    await prisma.lead.create({ data: { ...data, ownerId } });
    added++;
  }
  refresh();
  return { ok: true, message: `${added} added${skipped ? `, ${skipped} skipped as incomplete or already in the pipeline` : ""}.` };
}
