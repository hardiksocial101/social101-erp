import { NextRequest } from "next/server";
import { apiAccount } from "@/lib/chat";
import { prisma } from "@/lib/prisma";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await apiAccount();
  if (!account) return new Response("Sign in first", { status: 401 });
  const hr = account.role === "ADMIN" || account.role === "HR";
  const c = hr ? await prisma.candidate.findUnique({ where: { id: (await params).id } }) : null;
  if (!c?.resumeData || !c.resumeMime) return new Response("Not found", { status: 404 });
  const inline = c.resumeMime === "application/pdf";
  return new Response(new Uint8Array(c.resumeData), {
    headers: {
      "Content-Type": c.resumeMime,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(c.resumeName ?? "resume")}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
