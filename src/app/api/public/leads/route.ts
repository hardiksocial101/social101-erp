import { NextRequest } from "next/server";
import { corsHeaders } from "@/lib/cors";
import { websiteEnquiry } from "@/lib/lead-intake";

/** Enquiries posted from the company website's own form, as form data or JSON. */
export async function POST(request: NextRequest) {
  const headers = corsHeaders(request.headers.get("origin"));
  if (Number(request.headers.get("content-length") ?? 0) > 100 * 1024) return Response.json({ error: "That's too large." }, { status: 413, headers });
  let get: (key: string) => unknown;
  let services: string[];
  try {
    if (request.headers.get("content-type")?.includes("application/json")) {
      const body = (await request.json()) as Record<string, unknown>;
      get = (key) => body?.[key];
      services = Array.isArray(body?.services) ? body.services.map(String) : [];
    } else {
      const form = await request.formData();
      get = (key) => form.get(key);
      services = form.getAll("services").map(String);
    }
  } catch {
    return Response.json({ error: "Send the enquiry as form data or JSON." }, { status: 400, headers });
  }
  const result = await websiteEnquiry(get, services);
  if ("error" in result) return Response.json({ error: result.error }, { status: 400, headers });
  return Response.json({ ok: true }, { headers });
}

export function OPTIONS(request: NextRequest) {
  return new Response(null, { status: 204, headers: corsHeaders(request.headers.get("origin")) });
}
