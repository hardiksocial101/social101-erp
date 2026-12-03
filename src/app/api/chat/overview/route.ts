import { apiAccount, chatOverview } from "@/lib/chat";

export async function GET() {
  const account = await apiAccount();
  if (!account) return Response.json({ error: "Signed out" }, { status: 401 });
  return Response.json({ channels: await chatOverview(account.employeeId) }, { headers: { "Cache-Control": "no-store" } });
}
