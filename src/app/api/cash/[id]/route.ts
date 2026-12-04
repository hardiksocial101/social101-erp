import { NextRequest } from "next/server";
import { record } from "@/lib/audit";
import { apiAccount } from "@/lib/chat";
import { fileResponse } from "@/lib/file-response";
import { isFinance } from "@/lib/finance";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await apiAccount();
  if (!account) return new Response("Sign in first", { status: 401 });
  const entry = isFinance(account) ? await prisma.cashEntry.findUnique({ where: { id: (await params).id } }) : null;
  if (!entry?.fileData || !entry.mimeType) return new Response("Not found", { status: 404 });
  if (!request.headers.get("range")) await record(account, "DOWNLOAD", `Opened the receipt of cash voucher ${entry.number}`);
  return fileResponse(request, entry.fileData, { mime: entry.mimeType, name: entry.fileName ?? "receipt" });
}
