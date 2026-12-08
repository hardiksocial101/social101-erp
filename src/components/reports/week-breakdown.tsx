import { CircleCheck, CircleDashed } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { WeekActivity } from "@/lib/week-activity";

const short = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const weekday = (d: Date) => d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });

/** A week's to-dos and daily reports, day by day, with what got done and what is still open. */
export function WeekBreakdown({ week }: { week: WeekActivity }) {
  const { totals } = week;
  const stats = [
    { label: "Tasks planned", value: totals.tasks },
    { label: "Done", value: totals.done },
    { label: "Still pending", value: totals.pending },
    { label: "Daily reports", value: `${totals.reports} of ${totals.workdays}` },
  ];
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg border border-neutral-200 px-3 py-2">
            <dt className="text-xs text-neutral-500">{s.label}</dt>
            <dd className="text-xl font-semibold text-neutral-900">{s.value}</dd>
          </div>
        ))}
      </dl>
      {totals.carriedIn > 0 && (
        <p className="text-xs text-neutral-500">
          {totals.carriedIn === 1 ? "1 task was" : `${totals.carriedIn} tasks were`} carried over from the week before.
        </p>
      )}

      {week.pending.length > 0 && (
        <div className="rounded-lg border border-warning/30 bg-warning/5 px-3 py-2">
          <p className="text-sm font-medium text-warning">Still pending</p>
          <ul className="mt-1 space-y-1">
            {week.pending.map((p, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-neutral-700">
                <CircleDashed className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                <span>
                  {p.description} <span className="text-xs text-neutral-500">· planned {short(p.since)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ol className="space-y-3">
        {week.days.map((day) => {
          const done = day.items.filter((i) => i.completed).length;
          return (
            <li key={day.date.getTime()} className="rounded-lg border border-neutral-200 px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium text-neutral-900">{weekday(day.date)}</p>
                {day.away === "leave" && <Badge variant="secondary">On leave</Badge>}
                {day.away === "holiday" && <Badge variant="secondary">Holiday</Badge>}
                {!day.away && day.items.length > 0 && (
                  <Badge variant="outline">
                    {done} of {day.items.length} done
                  </Badge>
                )}
                {!day.away && !day.future && !day.planned && day.items.length > 0 && <Badge variant="secondary">Plan not confirmed</Badge>}
              </div>

              {day.future ? (
                <p className="mt-1 text-xs text-neutral-500">Not yet.</p>
              ) : (
                <>
                  {day.items.length > 0 ? (
                    <ul className="mt-2 space-y-1">
                      {day.items.map((item) => (
                        <li key={item.id} className="flex items-start gap-2 text-sm">
                          {item.completed ? (
                            <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-label="Done" />
                          ) : (
                            <CircleDashed className="mt-0.5 size-4 shrink-0 text-neutral-400" aria-label="Not done" />
                          )}
                          <span className={item.completed ? "text-neutral-500 line-through" : "text-neutral-700"}>{item.description}</span>
                          {item.carriedFrom && <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-xs text-neutral-600">from {short(item.carriedFrom)}</span>}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    !day.away && <p className="mt-1 text-xs text-neutral-500">{day.today ? "No to-do list yet." : "No to-do list."}</p>
                  )}
                  {day.report ? (
                    <div className="mt-2 border-t border-neutral-100 pt-2 text-sm">
                      <p className="text-xs font-medium text-neutral-500">Daily report</p>
                      <p className="whitespace-pre-line text-neutral-700">{day.report.summary}</p>
                      {day.report.blockers && (
                        <p className="mt-1 whitespace-pre-line text-neutral-700">
                          <span className="font-medium">Blockers:</span> {day.report.blockers}
                        </p>
                      )}
                    </div>
                  ) : (
                    !day.away && <p className="mt-2 text-xs text-neutral-500">{day.today ? "No daily report yet." : "No daily report."}</p>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
