import { change } from "@/lib/meta/numbers";
import { cn } from "@/lib/utils";

/** One figure, and how it moved against the period before. `better` says which direction is good news. */
export function StatTile({ label, value, now, before, better, note }: { label: string; value: string; now?: number | null; before?: number | null; better?: "up" | "down"; note?: string }) {
  const moved = change(now, before);
  const good = moved !== null && moved !== 0 && better ? (moved > 0) === (better === "up") : null;
  return (
    <div className="rounded-2xl border bg-card p-4">
      <p className="text-xs text-neutral-500">{label}</p>
      <p className="mt-1 text-xl font-semibold break-words">{value}</p>
      <p className={cn("text-xs", good === null ? "text-neutral-500" : good ? "text-success" : "text-destructive")}>
        {moved === null ? note ?? " " : moved === 0 ? "No change" : `${moved > 0 ? "▲" : "▼"} ${Math.abs(moved)}% on the period before`}
        {moved !== null && note ? <span className="text-neutral-500"> · {note}</span> : null}
      </p>
    </div>
  );
}
