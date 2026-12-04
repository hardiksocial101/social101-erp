import { NextRequest } from "next/server";
import { receiveApplication } from "@/lib/applications";
import { corsHeaders } from "@/lib/cors";
import { formDataFrom, readLimited } from "@/lib/read-body";

/** Applications posted straight from the company website (multipart form data). */
export async function POST(request: NextRequest) {
  const headers = corsHeaders(request.headers.get("origin"));
  const raw = await readLimited(request, 3 * 1024 * 1024);
  if (!raw) return Response.json({ error: "The upload is too large." }, { status: 413, headers });
  let form: FormData;
  try {
    form = await formDataFrom(request, raw);
  } catch {
    return Response.json({ error: "Send the application as form data." }, { status: 400, headers });
  }
  const result = await receiveApplication(String(form.get("job") ?? ""), form, "WEBSITE");
  if ("error" in result) return Response.json({ error: result.error }, { status: 400, headers });
  return Response.json({ ok: true }, { headers });
}

export function OPTIONS(request: NextRequest) {
  return new Response(null, { status: 204, headers: corsHeaders(request.headers.get("origin")) });
}
