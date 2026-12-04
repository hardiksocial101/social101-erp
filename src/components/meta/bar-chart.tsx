"use client";

import { useState } from "react";

export type Point = { key: string; label: string; value: number; text: string };

/** A rounded number at or above the largest value, so the gridlines read cleanly. */
function ceiling(max: number) {
  if (max <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 2.5, 5, 10].map((m) => m * power).find((v) => v >= max)!;
}

const short = (v: number) => new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(v);

/**
 * One measure, day by day. A single series, so the title names it and there is no legend. Hover,
 * tap or tab to a bar for its figure; the same figures are in the table underneath.
 */
export function BarChart({ title, points }: { title: string; points: Point[] }) {
  const [active, setActive] = useState<number | null>(null);
  if (!points.length) return <p className="text-sm text-neutral-500">No daily figures yet.</p>;
  const top = ceiling(Math.max(...points.map((p) => p.value)));
  const shown = active === null ? null : points[active];
  return (
    <figure className="space-y-2">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-semibold">{title}</span>
        <span className="text-xs text-neutral-500 tabular-nums" aria-live="polite">{shown ? `${shown.label}: ${shown.text}` : "Point at a bar for the day"}</span>
      </figcaption>
      <div className="flex gap-2">
        <div className="flex h-40 flex-col justify-between text-right text-[0.65rem] leading-none text-neutral-500 tabular-nums" aria-hidden>
          <span>{short(top)}</span>
          <span>{short(top / 2)}</span>
          <span>0</span>
        </div>
        <div className="relative h-40 min-w-0 flex-1" onPointerLeave={() => setActive(null)}>
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between" aria-hidden>
            <div className="border-t border-border" />
            <div className="border-t border-border" />
            <div className="border-t border-border" />
          </div>
          <div className="relative flex h-full items-end gap-[2px]">
            {points.map((p, i) => (
              <button
                key={p.key}
                type="button"
                aria-label={`${p.label}: ${p.text}`}
                onPointerEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                onClick={() => setActive(i)}
                className="flex h-full min-w-0 flex-1 cursor-default items-end justify-center"
              >
                <span
                  className={`block w-full max-w-6 rounded-t-[4px] bg-primary ${active !== null && active !== i ? "opacity-45" : ""}`}
                  style={{ height: p.value > 0 ? `max(2px, ${(p.value / top) * 100}%)` : 0 }}
                />
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="flex justify-between pl-9 text-[0.65rem] text-neutral-500" aria-hidden>
        <span>{points[0].label}</span>
        {points.length > 2 && <span>{points[Math.floor(points.length / 2)].label}</span>}
        <span>{points.at(-1)!.label}</span>
      </div>
      <details className="text-xs">
        <summary className="cursor-pointer text-neutral-500">Show as a table</summary>
        <div className="mt-2 max-h-52 overflow-auto rounded-xl border">
          <table className="w-full">
            <tbody>
              {points.map((p) => (
                <tr key={p.key} className="border-b last:border-0">
                  <th scope="row" className="px-3 py-1 text-left font-normal">{p.label}</th>
                  <td className="px-3 py-1 text-right tabular-nums">{p.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
