import { ProgressBar } from "@/components/agency/ui";
import type { Part } from "@/lib/appraisal";

export function ScoreParts({ parts }: { parts: Part[] }) {
  return (
    <ul className="space-y-3">
      {parts.map((p) => (
        <li key={p.key} className="space-y-1">
          <div className="flex justify-between gap-3 text-sm">
            <span className="font-medium">{p.label} <span className="text-xs font-normal text-neutral-500">weight {p.weight}</span></span>
            <span className="font-semibold">{p.score === null ? "Not counted" : `${p.score}/100`}</span>
          </div>
          {p.score !== null && <ProgressBar done={p.score} total={100} />}
          <p className="text-xs text-neutral-500">{p.detail}</p>
        </li>
      ))}
    </ul>
  );
}
