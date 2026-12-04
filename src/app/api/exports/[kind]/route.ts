import { NextRequest } from "next/server";
import { record } from "@/lib/audit";
import { moduleAccount } from "@/lib/access";
import { EXPORTS, exportRange } from "@/lib/exports";
import { csvCell } from "@/lib/payroll";

export async function GET(request: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const account = await moduleAccount("exports");
  if (!account) return new Response("Not found", { status: 404 });
  const { kind } = await params;
  const info = Object.hasOwn(EXPORTS, kind) ? EXPORTS[kind] : null;
  if (!info || !(await info.allowed(account))) return new Response("Not found", { status: 404 });

  const q = request.nextUrl.searchParams;
  const range = exportRange(q.get("from"), q.get("to"));
  const rows = await info.rows(account, { ...range, period: q.get("period") ?? "" });
  await record(account, "DOWNLOAD", `Downloaded ${info.title.toLowerCase()} (${Math.max(rows.length - 1, 0)} rows)`, { alert: ["salaries", "structures", "leads", "cash", "team", "activity"].includes(kind) });
  const suffix = info.filter === "range" ? `${range.from.toISOString().slice(0, 10)}-to-${range.to.toISOString().slice(0, 10)}` : info.filter === "period" ? (q.get("period") || "current").replace(/[^\w-]/g, "") : new Date().toISOString().slice(0, 10);
  // The leading mark tells spreadsheet apps the file is UTF-8, so names and ₹ read correctly.
  return new Response(`﻿${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${kind}-${suffix}.csv"`, "Cache-Control": "no-store" },
  });
}
