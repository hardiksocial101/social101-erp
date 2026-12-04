import "server-only";

import { OPEN_STAGES, phoneKey, SOURCE_LABEL } from "@/lib/crm-shared";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

export type Enquiry = {
  name: string;
  company?: string | null;
  phone?: string | null;
  email?: string | null;
  city?: string | null;
  services?: string | null;
  budget?: string | null;
  message?: string | null;
  source: string;
  campaign?: string | null;
  adName?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  clickId?: string | null;
  pageUrl?: string | null;
  isTest?: boolean;
};

const clip = (v: string | null | undefined, n: number) => {
  const t = (v ?? "").trim();
  return t ? t.slice(0, n) : null;
};

export function tidy(e: Enquiry) {
  const phone = clip(e.phone, 40);
  return {
    name: clip(e.name, 150) ?? "Unnamed enquiry",
    company: clip(e.company, 150),
    phone,
    phoneKey: phoneKey(phone),
    email: clip(e.email, 150)?.toLowerCase() ?? null,
    city: clip(e.city, 100),
    services: clip(e.services, 150),
    budget: clip(e.budget, 100),
    message: clip(e.message, 5000),
    source: e.source,
    campaign: clip(e.campaign, 150),
    adName: clip(e.adName, 150),
    utmSource: clip(e.utmSource, 100),
    utmMedium: clip(e.utmMedium, 100),
    utmCampaign: clip(e.utmCampaign, 150),
    clickId: clip(e.clickId, 500),
    pageUrl: clip(e.pageUrl, 1000),
    isTest: Boolean(e.isTest),
  };
}

/** An enquiry still being worked from the same phone number or email. */
export function openMatch(data: { phoneKey: string | null; email: string | null }, notId?: string) {
  const either = [...(data.phoneKey ? [{ phoneKey: data.phoneKey }] : []), ...(data.email ? [{ email: data.email }] : [])];
  if (!either.length) return Promise.resolve(null);
  return prisma.lead.findFirst({ where: { OR: either, stage: { in: OPEN_STAGES }, duplicateOfId: null, ...(notId && { id: { not: notId } }) }, orderBy: { createdAt: "asc" } });
}

/** Everyone allowed to see leads: the only people a lead can belong to or be announced to. */
const mayHoldLeads = { status: { not: "EXITED" }, user: { status: "ACTIVE", role: { in: ["ADMIN", "BD_EXECUTIVE"] } } };

export async function leadPeople() {
  return prisma.employee.findMany({ where: mayHoldLeads, select: { id: true, firstName: true, lastName: true }, orderBy: { firstName: "asc" } });
}

export async function leadOwner(id: string | null | undefined) {
  return id ? prisma.employee.findFirst({ where: { id, ...mayHoldLeads } }) : null;
}

export async function defaultOwner() {
  return (await leadOwner((await getSettings()).leadOwnerId))?.id ?? null;
}

/** The owner if they still may see leads, otherwise everyone who can. */
async function hearsAbout(ownerId: string | null) {
  const owner = await leadOwner(ownerId);
  return owner ? [owner.id] : (await leadPeople()).map((p) => p.id);
}

export async function announceLead(lead: { id: string; name: string; source: string; ownerId: string | null; phone: string | null; isTest: boolean }, again = false) {
  await notify(await hearsAbout(lead.ownerId), {
    type: "LEAD",
    title: `${lead.isTest ? "Test lead" : again ? "Enquired again" : "New lead"}: ${lead.name} (${SOURCE_LABEL[lead.source] ?? lead.source})`,
    body: lead.phone ?? undefined,
    link: `/crm/${lead.id}`,
  });
}

/** Records an enquiry. Someone already in the pipeline gets a note on their record, not a second card. */
export async function takeEnquiry(enquiry: Enquiry) {
  const data = tidy(enquiry);
  const existing = data.isTest ? null : await openMatch(data);
  if (existing) {
    await prisma.lead.update({
      where: { id: existing.id },
      data: { lastActivityAt: new Date(), activities: { create: { kind: "ENQUIRY", body: [`Enquired again via ${SOURCE_LABEL[data.source] ?? data.source}`, data.campaign ?? data.utmCampaign, data.message].filter(Boolean).join(" · ") } } },
    });
    await announceLead(existing, true);
    return existing.id;
  }
  const lead = await prisma.lead.create({ data: { ...data, ownerId: await defaultOwner() } });
  await announceLead(lead);
  return lead.id;
}

/** Tells a lead's owner, once, when a follow-up time arrives. */
export async function sendFollowUpAlerts() {
  const due = await prisma.lead.findMany({ where: { stage: { in: OPEN_STAGES }, nextFollowUpAt: { lte: new Date() }, followUpAlertedAt: null }, take: 20 });
  for (const lead of due) {
    const claim = await prisma.lead.updateMany({ where: { id: lead.id, followUpAlertedAt: null }, data: { followUpAlertedAt: new Date() } });
    if (!claim.count) continue;
    await notify(await hearsAbout(lead.ownerId), { type: "LEAD_FOLLOW_UP", title: `Follow up: ${lead.name}`, body: lead.phone ?? lead.company ?? undefined, link: `/crm/${lead.id}` });
  }
}
