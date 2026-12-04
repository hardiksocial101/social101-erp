import { NextRequest } from "next/server";
import { holdAdLead, keepIds, sameSecret, settleAdLead } from "@/lib/ad-leads";
import { readLimited } from "@/lib/read-body";

type Payload = {
  lead_id?: string;
  google_key?: string;
  campaign_id?: string;
  form_id?: string;
  gcl_id?: string;
  is_test?: boolean;
  user_column_data?: { column_id?: string; column_name?: string; string_value?: string }[];
};

const reply = (status: number, message?: string) => Response.json(message ? { message } : {}, { status });

// Google Ads lead form webhook. The shared key travels in the body; a 5xx answer asks Google to retry.
export async function POST(request: NextRequest) {
  const expected = process.env.GOOGLE_LEADS_KEY;
  if (!expected) return reply(503, "Lead delivery is not switched on yet.");
  const bytes = await readLimited(request, 100_000);
  if (!bytes) return reply(413, "Too large.");
  const raw = bytes.toString("utf8");
  let body: Payload;
  try {
    body = JSON.parse(keepIds(raw)) as Payload;
  } catch {
    return reply(400, "Send JSON.");
  }
  if (!sameSecret(String(body.google_key ?? ""), expected)) return reply(401, "The key doesn't match.");
  if (!body.lead_id) return reply(400, "lead_id is missing.");

  const columns = (body.user_column_data ?? []).filter((c) => c.string_value);
  const of = (...ids: string[]) => columns.find((c) => ids.includes(c.column_id ?? ""))?.string_value ?? "";
  const used = ["FULL_NAME", "FIRST_NAME", "LAST_NAME", "EMAIL", "WORK_EMAIL", "PHONE_NUMBER", "PHONE_NUMBER_VERIFIED", "WORK_PHONE", "CITY", "COMPANY_NAME"];
  const extra = columns.filter((c) => !used.includes(c.column_id ?? "")).map((c) => `${c.column_name || (c.column_id ?? "answer").replace(/_/g, " ").toLowerCase()}: ${c.string_value}`);

  const { lead, fresh } = await holdAdLead(`google:${String(body.lead_id).slice(0, 150)}`, {
    name: of("FULL_NAME") || [of("FIRST_NAME"), of("LAST_NAME")].filter(Boolean).join(" ") || "Google lead",
    email: of("EMAIL", "WORK_EMAIL"),
    phone: of("PHONE_NUMBER", "PHONE_NUMBER_VERIFIED", "WORK_PHONE"),
    city: of("CITY"),
    company: of("COMPANY_NAME"),
    message: extra.join("\n"),
    source: "GOOGLE_AD",
    campaign: body.campaign_id ? `Campaign ${body.campaign_id}` : null,
    clickId: body.gcl_id,
    isTest: body.is_test === true,
  });
  if (fresh) await settleAdLead(lead.id);
  return reply(200);
}
