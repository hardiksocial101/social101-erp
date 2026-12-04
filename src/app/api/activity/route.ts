import { NextRequest } from "next/server";
import { activityWhere } from "@/lib/activity";
import { record } from "@/lib/audit";
import { ACTIONS, type Action } from "@/lib/audit-actions";
import { apiAccount } from "@/lib/chat";
import { formatDateTime } from "@/lib/date";
import { csvCell } from "@/lib/payroll";
import { prisma } from "@/lib/prisma";

// The activity log as a spreadsheet, for admins.
export async function GET(request: NextRequest) {
  const account = await apiAccount();
  if (account?.role !== "ADMIN") return new Response("Not found", { status: 404 });
  const rows = await prisma.activityLog.findMany({ where: activityWhere(Object.fromEntries(request.nextUrl.searchParams)), orderBy: { at: "desc" }, take: 20_000 });
  await record(account, "DOWNLOAD", `Downloaded the activity log (${rows.length} rows)`);
  const table = [["When", "Who", "Kind", "What", "Address"], ...rows.map((r) => [formatDateTime(r.at), r.actorName, ACTIONS[r.action as Action]?.[1] ?? r.action, r.summary, r.ip ?? ""])];
  return new Response(`﻿${table.map((r) => r.map(csvCell).join(",")).join("\r\n")}`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="activity-log.csv"', "Cache-Control": "no-store" },
  });
}
