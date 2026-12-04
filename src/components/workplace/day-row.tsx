import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { KIND_NAME, SECTOR_LABEL, sectorList } from "@/lib/festivals";

type Day = { id: string; date: Date; name: string; kind: string; note: string | null; sectors: string | null; check: boolean };

export function DayRow({ day, select, planned }: { day: Day; select?: boolean; planned?: boolean }) {
  return (
    <li className="flex items-start gap-3 py-3">
      {select && <input type="checkbox" name="dayId" value={day.id} disabled={planned} aria-label={`Tick ${day.name}`} className="mt-1 size-4 shrink-0 accent-[#c4531a] disabled:opacity-40" />}
      <p className="w-14 shrink-0 text-center leading-tight">
        <span className="block text-xl font-semibold">{day.date.getUTCDate()}</span>
        <span className="block text-[0.65rem] font-semibold text-neutral-500 uppercase">{day.date.toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" })}</span>
      </p>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="flex flex-wrap items-center gap-2">
          <Link href={`/festivals/${day.id}`} className="font-semibold break-words hover:underline">{day.name}</Link>
          <Badge variant={day.kind === "OBSERVANCE" ? "outline" : "secondary"}>{KIND_NAME[day.kind] ?? day.kind}</Badge>
          {day.check && <Badge variant="outline" className="border-warning text-warning">Confirm date</Badge>}
          {planned && <Badge variant="secondary">On their calendar</Badge>}
        </p>
        {day.note && <p className="text-sm break-words text-neutral-600">{day.note}</p>}
        <p className="text-xs text-neutral-500">{sectorList(day.sectors).map((s) => SECTOR_LABEL[s] ?? s).join(" · ")}</p>
      </div>
      <Link href={`/festivals/${day.id}`} className="shrink-0 text-sm font-semibold text-primary hover:underline">Plan</Link>
    </li>
  );
}
