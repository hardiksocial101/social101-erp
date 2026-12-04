import { fileResponse } from "@/lib/file-response";
import { NextRequest } from "next/server";
import { apiAccount } from "@/lib/chat";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await apiAccount();
  if (!account) return new Response("Sign in first", { status: 401 });
  const hr = account.role === "ADMIN" || account.role === "HR";
  const c = hr ? await prisma.candidate.findUnique({ where: { id: (await params).id } }) : null;
  if (!c?.resumeData || !c.resumeMime) return new Response("Not found", { status: 404 });
  return fileResponse(request, c.resumeData, { mime: c.resumeMime, name: c.resumeName ?? "resume" });
}
