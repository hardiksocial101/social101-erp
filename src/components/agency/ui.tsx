import { cn } from "@/lib/utils";

export const selectClass = "h-10 w-full cursor-pointer rounded-xl border border-input bg-card px-3 text-sm";

export function ProgressBar({ done, total }: { done: number; total: number }) {
  const pct = Math.min(Math.round((done / total) * 100), 100);
  return (
    <div className="h-1.5 rounded-full bg-neutral-100">
      <div className={cn("h-1.5 rounded-full", pct >= 100 ? "bg-success" : "bg-primary")} style={{ width: `${pct}%` }} />
    </div>
  );
}
