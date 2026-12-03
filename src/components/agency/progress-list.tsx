import { ProgressButtons } from "@/components/agency/client-forms";
import { ProgressBar } from "@/components/agency/ui";
import type { Progress } from "@/lib/deliverables";

export function ProgressList({ rows, canRecord }: { rows: Progress; canRecord: boolean }) {
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.id} className="text-sm">
          <div className="mb-1 flex items-center justify-between gap-3">
            <span className="font-medium">{r.name}</span>
            <span className="flex items-center gap-2 tabular-nums">
              {r.done} of {r.monthly}
              {r.kind === "MANUAL" && canRecord && <ProgressButtons targetId={r.id} />}
            </span>
          </div>
          <ProgressBar done={r.done} total={r.monthly} />
        </li>
      ))}
    </ul>
  );
}
