import { after, NextRequest } from "next/server";
import { fetchMetaDetails, holdAdLead, keepIds, sameSecret, validMetaSignature } from "@/lib/ad-leads";
import { readLimited } from "@/lib/read-body";

// Meta's webhook for lead ads. Setup is checked with a GET; each lead arrives as a signed POST.
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const expected = process.env.META_VERIFY_TOKEN;
  if (q.get("hub.mode") === "subscribe" && expected && sameSecret(q.get("hub.verify_token") ?? "", expected)) {
    return new Response(q.get("hub.challenge") ?? "", { headers: { "Content-Type": "text/plain" } });
  }
  return new Response("Forbidden", { status: 403 });
}

type Notice = { entry?: { changes?: { field?: string; value?: { leadgen_id?: string; form_id?: string } }[] }[] };

export async function POST(request: NextRequest) {
  const bytes = await readLimited(request, 500_000);
  if (!bytes) return new Response("Too large", { status: 413 });
  const raw = bytes.toString("utf8");
  if (!validMetaSignature(raw, request.headers.get("x-hub-signature-256"))) return new Response("Bad signature", { status: 401 });
  let notice: Notice;
  try {
    notice = JSON.parse(keepIds(raw)) as Notice;
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const waiting: string[] = [];
  for (const change of (notice.entry ?? []).flatMap((e) => e.changes ?? [])) {
    const id = change.field === "leadgen" ? change.value?.leadgen_id : null;
    if (!id || !/^\d{1,40}$/.test(String(id))) continue;
    // Saved before answering, so nothing is lost even if fetching the answers fails.
    const { lead, fresh } = await holdAdLead(`meta:${id}`, { name: "Meta lead (answers pending)", source: "META_AD", campaign: change.value?.form_id ? `Form ${change.value.form_id}` : null }, true);
    if (fresh) waiting.push(lead.id);
  }
  after(async () => {
    for (const id of waiting) await fetchMetaDetails(id);
  });
  return new Response("OK");
}
