import { fileResponse } from "@/lib/file-response";
import { NextRequest } from "next/server";
import { moduleAccount } from "@/lib/access";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await moduleAccount("hiring"))) return new Response("Not found", { status: 404 });
  const c = await prisma.candidate.findUnique({ where: { id: (await params).id } });
  if (!c?.resumeData || !c.resumeMime) return new Response("Not found", { status: 404 });
  return fileResponse(request, c.resumeData, { mime: c.resumeMime, name: c.resumeName ?? "resume" });
}
