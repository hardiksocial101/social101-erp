import { NextRequest } from "next/server";
import { moduleAccount } from "@/lib/access";
import { filteredDays } from "@/lib/days";
import { KIND_NAME, SECTOR_LABEL, sectorList } from "@/lib/festivals";

// Quoted, and never starting with a character a spreadsheet would run as a formula.
const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;

export async function GET(request: NextRequest) {
  const account = await moduleAccount("festivals");
  if (!account) return new Response("Not found", { status: 404 });
  const { days } = await filteredDays(Object.fromEntries(request.nextUrl.searchParams), account);
  const rows = [
    ["Date", "Day", "Name", "Type", "Suits", "Content idea", "Date to confirm"],
    ...days.map((d) => [
      d.date.toISOString().slice(0, 10),
      d.date.toLocaleDateString("en-IN", { weekday: "long", timeZone: "UTC" }),
      d.name,
      KIND_NAME[d.kind] ?? d.kind,
      sectorList(d.sectors).map((s) => SECTOR_LABEL[s] ?? s).join(", "),
      d.note ?? "",
      d.check ? "Yes" : "",
    ]),
  ];
  return new Response(`﻿${rows.map((r) => r.map(cell).join(",")).join("\r\n")}`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="festivals-and-days.csv"' },
  });
}
