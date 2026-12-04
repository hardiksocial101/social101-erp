import { moduleAccount } from "@/lib/access";
import { fileResponse } from "@/lib/file-response";
import { NextRequest } from "next/server";
import { accessibleChannel } from "@/lib/chat";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await moduleAccount("chat");
  if (!account) return new Response("Sign in first", { status: 401 });

  const { id } = await params;
  const file = await prisma.chatFile.findUnique({ where: { id }, include: { message: { select: { channelId: true, deletedAt: true } } } });
  // Only people who can read the conversation can read its files.
  if (!file || file.message.deletedAt || !(await accessibleChannel(account.employeeId, file.message.channelId))) {
    return new Response("Not found", { status: 404 });
  }

  return fileResponse(request, file.data, { mime: file.mimeType, name: file.fileName, cache: "private, max-age=300" });
}
