import { NextRequest } from "next/server";
import { apiAccount } from "@/lib/chat";
import { prisma } from "@/lib/prisma";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await apiAccount())) return new Response("Sign in first", { status: 401 });
  const asset = await prisma.brandAsset.findUnique({ where: { id: (await params).id } });
  if (!asset) return new Response("Not found", { status: 404 });
  const inline = asset.mimeType === "application/pdf" || asset.mimeType.startsWith("image/");
  return new Response(new Uint8Array(asset.data), {
    headers: {
      "Content-Type": asset.mimeType,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(asset.name)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=300",
    },
  });
}
