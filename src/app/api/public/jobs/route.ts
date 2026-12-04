import { NextRequest } from "next/server";
import { corsHeaders } from "@/lib/cors";
import { appLink } from "@/lib/mail";
import { prisma } from "@/lib/prisma";

/** Open roles, for the company website to list. */
export async function GET(request: NextRequest) {
  const jobs = await prisma.jobOpening.findMany({
    where: { status: "OPEN" },
    select: { slug: true, title: true, team: true, location: true, type: true, description: true },
    orderBy: { createdAt: "desc" },
  });
  return Response.json(
    { jobs: jobs.map((j) => ({ ...j, applyUrl: appLink(`/careers/${j.slug}`) ?? `/careers/${j.slug}` })) },
    { headers: { ...corsHeaders(request.headers.get("origin")), "Cache-Control": "public, max-age=60" } }
  );
}

export function OPTIONS(request: NextRequest) {
  return new Response(null, { status: 204, headers: corsHeaders(request.headers.get("origin")) });
}
