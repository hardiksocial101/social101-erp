import { moduleAccount } from "@/lib/access";
import { NextRequest } from "next/server";
import { accessibleChannel, channelMessages, channelPresence } from "@/lib/chat";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await moduleAccount("chat");
  if (!account) return Response.json({ error: "Signed out" }, { status: 401 });

  const { id } = await params;
  // One answer for "missing" and "not yours".
  if (!(await accessibleChannel(account.employeeId, id))) return Response.json({ error: "Not found" }, { status: 404 });

  const since = new Date(request.nextUrl.searchParams.get("since") ?? "");
  const [messages, presence] = await Promise.all([
    channelMessages(id, Number.isNaN(since.getTime()) ? undefined : since),
    channelPresence(id, account.employeeId),
  ]);
  return Response.json({ messages, ...presence }, { headers: { "Cache-Control": "no-store" } });
}
