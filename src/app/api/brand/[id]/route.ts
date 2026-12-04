import { fileResponse } from "@/lib/file-response";
import { NextRequest } from "next/server";
import { apiAccount } from "@/lib/chat";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await apiAccount())) return new Response("Sign in first", { status: 401 });
  const asset = await prisma.brandAsset.findUnique({ where: { id: (await params).id } });
  if (!asset) return new Response("Not found", { status: 404 });
  return fileResponse(request, asset.data, { mime: asset.mimeType, name: asset.name, cache: "private, max-age=300" });
}
