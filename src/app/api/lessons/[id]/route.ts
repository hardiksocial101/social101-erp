import { NextRequest } from "next/server";
import { moduleAccount } from "@/lib/access";
import { fileResponse } from "@/lib/file-response";
import { canManageLearning, forRole } from "@/lib/learning";
import { prisma } from "@/lib/prisma";

// A lesson's file goes to whoever the module is meant for, and to those who manage learning.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await moduleAccount("learning");
  if (!account) return new Response("Not found", { status: 404 });
  const me = await prisma.employee.findUniqueOrThrow({ where: { id: account.employeeId }, select: { jobRole: true } });
  const lesson = await prisma.lesson.findFirst({ where: { id: (await params).id, ...(!canManageLearning(account.role) && { module: forRole(me.jobRole) }) } });
  if (!lesson?.fileData || !lesson.mimeType) return new Response("Not found", { status: 404 });
  return fileResponse(request, lesson.fileData, { mime: lesson.mimeType, name: lesson.fileName ?? "file", cache: "private, max-age=300" });
}
