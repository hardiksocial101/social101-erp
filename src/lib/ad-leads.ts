import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { OPEN_STAGES, phoneKey } from "@/lib/crm-shared";
import { announceLead, defaultOwner, openMatch, tidy, type Enquiry } from "@/lib/leads";
import { prisma } from "@/lib/prisma";

const GRAPH = () => `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v27.0"}`;

export const metaStatus = () => ({ verifyToken: Boolean(process.env.META_VERIFY_TOKEN), appSecret: Boolean(process.env.META_APP_SECRET), pageToken: Boolean(process.env.META_PAGE_TOKEN) });
export const googleConfigured = () => Boolean(process.env.GOOGLE_LEADS_KEY);

/** Compares secrets without giving away how much of a guess was right. */
export function sameSecret(given: string, expected: string) {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function validMetaSignature(raw: string, header: string | null) {
  const secret = process.env.META_APP_SECRET;
  if (!secret || !header?.startsWith("sha256=")) return false;
  return sameSecret(header.slice(7), createHmac("sha256", secret).update(raw, "utf8").digest("hex"));
}

/** Ad platform ids can be longer than JavaScript numbers hold, so they are read as text. */
export const keepIds = (raw: string) => raw.replace(/("(?:leadgen_id|page_id|form_id|ad_id|adgroup_id|campaign_id|creative_id|asset_group_id)"\s*:\s*)(\d+)/g, '$1"$2"');

type Field = { name: string; values: string[] };

/** Turns the answers on a Meta lead form into our fields; anything unrecognised is kept in the message. */
export function fromMetaFields(fields: Field[]) {
  const known = new Map(fields.map((f) => [f.name, (f.values ?? []).join(", ")]));
  const take = (...names: string[]) => {
    for (const n of names) {
      const v = known.get(n);
      if (v) {
        names.forEach((x) => known.delete(x));
        return v;
      }
    }
    return "";
  };
  const first = known.get("first_name") ?? "";
  const last = known.get("last_name") ?? "";
  const name = take("full_name") || [first, last].filter(Boolean).join(" ");
  known.delete("first_name");
  known.delete("last_name");
  const result = { name, email: take("email", "work_email"), phone: take("phone_number", "work_phone_number", "phone"), city: take("city"), company: take("company_name", "company") };
  return { ...result, message: [...known].filter(([, v]) => v).map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`).join("\n") };
}

async function graph(path: string, fields: string) {
  const token = process.env.META_PAGE_TOKEN!;
  const query = new URLSearchParams({ fields, access_token: token });
  if (process.env.META_APP_SECRET) query.set("appsecret_proof", createHmac("sha256", process.env.META_APP_SECRET).update(token).digest("hex"));
  const response = await fetch(`${GRAPH()}/${path}?${query}`, { signal: AbortSignal.timeout(15_000), cache: "no-store" });
  const body = (await response.json()) as Record<string, unknown> & { error?: { message?: string } };
  if (!response.ok || body.error) throw new Error(body.error?.message ?? `Meta answered ${response.status}`);
  return body;
}

/** Records an ad lead under the platform's own id, so a repeat delivery changes nothing. */
export async function holdAdLead(externalId: string, enquiry: Enquiry, needsDetails = false) {
  const existing = await prisma.lead.findUnique({ where: { externalId } });
  if (existing) return { lead: existing, fresh: false };
  try {
    return { lead: await prisma.lead.create({ data: { ...tidy(enquiry), externalId, needsDetails, ownerId: await defaultOwner() } }), fresh: true };
  } catch (error) {
    const raced = await prisma.lead.findUnique({ where: { externalId } });
    if (raced) return { lead: raced, fresh: false };
    throw error;
  }
}

/** If this person is already in the pipeline, notes the new enquiry there and tucks the new record away. */
export async function settleAdLead(leadId: string) {
  const lead = await prisma.lead.findUniqueOrThrow({ where: { id: leadId } });
  const earlier = lead.isTest ? null : await openMatch(lead, lead.id);
  if (!earlier || !OPEN_STAGES.includes(lead.stage)) return announceLead(lead);
  await prisma.$transaction([
    prisma.lead.update({ where: { id: lead.id }, data: { duplicateOfId: earlier.id } }),
    prisma.lead.update({ where: { id: earlier.id }, data: { lastActivityAt: new Date(), activities: { create: { kind: "ENQUIRY", body: ["Enquired again through an ad", lead.campaign, lead.message].filter(Boolean).join(" · ") } } } }),
  ]);
  return announceLead(earlier, true);
}

/** Fetches a held Meta lead's answers. Returns a reason if it couldn't. */
export async function fetchMetaDetails(leadId: string) {
  const lead = await prisma.lead.findUnique({ where: { id: leadId } });
  if (!lead?.needsDetails || !lead.externalId?.startsWith("meta:")) return null;
  if (!process.env.META_PAGE_TOKEN) {
    await announceLead(lead);
    return "The Meta page token isn't set in the hosting settings.";
  }
  const id = lead.externalId.slice(5);
  try {
    const data = await graph(id, "id,created_time,ad_id,form_id,field_data");
    const answers = fromMetaFields((data.field_data as Field[]) ?? []);
    // Campaign names are a bonus; the lead is complete without them.
    const names = await graph(id, "ad_name,campaign_name,platform").catch(() => ({}) as Record<string, unknown>);
    await prisma.lead.update({
      where: { id: leadId },
      data: {
        name: answers.name.slice(0, 150) || "Meta lead",
        email: answers.email.toLowerCase().slice(0, 150) || null,
        phone: answers.phone.slice(0, 40) || null,
        phoneKey: phoneKey(answers.phone),
        city: answers.city.slice(0, 100) || null,
        company: answers.company.slice(0, 150) || null,
        message: answers.message.slice(0, 5000) || null,
        ...(typeof names.campaign_name === "string" && { campaign: names.campaign_name.slice(0, 150) }),
        ...(typeof names.ad_name === "string" && { adName: names.ad_name.slice(0, 150) }),
        ...(names.platform === "ig" && { utmSource: "instagram" }),
        needsDetails: false,
      },
    });
    await settleAdLead(leadId);
    return null;
  } catch (error) {
    const reason = error instanceof Error ? error.message : "unknown error";
    console.error("Meta lead details not fetched:", reason);
    await announceLead(lead);
    return reason;
  }
}
