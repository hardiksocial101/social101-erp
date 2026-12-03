import { NextRequest } from "next/server";
import { accessibleChannel, apiAccount } from "@/lib/chat";
import { prisma } from "@/lib/prisma";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await apiAccount();
  if (!account) return new Response("Sign in first", { status: 401 });

  const { id } = await params;
  const file = await prisma.chatFile.findUnique({ where: { id }, include: { message: { select: { channelId: true, deletedAt: true } } } });
  // Only people who can read the conversation can read its files.
  if (!file || file.message.deletedAt || !(await accessibleChannel(account.employeeId, file.message.channelId))) {
    return new Response("Not found", { status: 404 });
  }

  const inline = file.mimeType === "application/pdf" || file.mimeType.startsWith("image/");
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=300",
    },
  });
}
