import { isOnClient } from "@/lib/client-scope";
import { fileResponse } from "@/lib/file-response";
import { NextRequest } from "next/server";
import { moduleAccount } from "@/lib/access";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await moduleAccount("clients");
  if (!account) return new Response("Not found", { status: 404 });
  const asset = await prisma.brandAsset.findUnique({ where: { id: (await params).id } });
  if (!asset || !(await isOnClient(account, asset.clientId))) return new Response("Not found", { status: 404 });
  return fileResponse(request, asset.data, { mime: asset.mimeType, name: asset.name, cache: "private, max-age=300" });
}
