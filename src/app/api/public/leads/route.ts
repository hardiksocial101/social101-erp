import { NextRequest } from "next/server";
import { corsHeaders } from "@/lib/cors";
import { websiteEnquiry } from "@/lib/lead-intake";
import { formDataFrom, readLimited } from "@/lib/read-body";

/** Enquiries posted from the company website's own form, as form data or JSON. */
export async function POST(request: NextRequest) {
  const headers = corsHeaders(request.headers.get("origin"));
  const raw = await readLimited(request, 100 * 1024);
  if (!raw) return Response.json({ error: "That's too large." }, { status: 413, headers });
  let get: (key: string) => unknown;
  let services: string[];
  try {
    if (request.headers.get("content-type")?.includes("application/json")) {
      const body = JSON.parse(raw.toString("utf8")) as Record<string, unknown>;
      get = (key) => body?.[key];
      services = Array.isArray(body?.services) ? body.services.map(String) : [];
    } else {
      const form = await formDataFrom(request, raw);
      get = (key) => form.get(key);
      services = form.getAll("services").map(String);
    }
  } catch {
    return Response.json({ error: "Send the enquiry as form data or JSON." }, { status: 400, headers });
  }
  const result = await websiteEnquiry(get, services, "api");
  if ("error" in result) return Response.json({ error: result.error }, { status: 400, headers });
  return Response.json({ ok: true }, { headers });
}

export function OPTIONS(request: NextRequest) {
  return new Response(null, { status: 204, headers: corsHeaders(request.headers.get("origin")) });
}
