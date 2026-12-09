"use client";

import { useActionState, useState } from "react";
import { Plus, X } from "lucide-react";
import { submitTodoList } from "@/app/actions/today-plan";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TodayPlanData } from "@/lib/today-plan";
import { cn } from "@/lib/utils";

export function TodoPlanForm({ plan, stay = false }: { plan: TodayPlanData; stay?: boolean }) {
  const [state, formAction, pending] = useActionState(submitTodoList, undefined);
  const preselected = plan.tasks.filter((t) => t.selected).length + plan.keptTaskIds.length;
  const blankRows = Math.max(plan.minimum - preselected, 1);
  const [rows, setRows] = useState<number[]>(Array.from({ length: Math.max(plan.notes.length, blankRows) }, (_, i) => i));

  return (
    // onReset keeps what was typed when something needs fixing.
    <form action={formAction} onReset={(e) => e.preventDefault()} className="space-y-5">
      {stay && <input type="hidden" name="stay" value="1" />}
      {plan.carried && !plan.submitted && (
        <p className="rounded-xl bg-accent p-3 text-sm">
          {plan.carried.count === 1 ? "1 unfinished to-do was" : `${plan.carried.count} unfinished to-dos were`} carried over from {plan.carried.since}. They&apos;re already in today&apos;s plan below.
        </p>
      )}
      {plan.keptTaskIds.map((id) => (
        <input key={id} type="hidden" name="taskId" value={id} />
      ))}

      {plan.tasks.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-semibold">From your tasks</legend>
          <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
            {plan.tasks.map((t) => (
              <label key={t.id} className="flex cursor-pointer items-start gap-3 rounded-xl border bg-card p-3 transition-colors hover:bg-accent/50 has-checked:border-primary/50 has-checked:bg-accent">
                <input type="checkbox" name="taskId" value={t.id} defaultChecked={t.selected} className="mt-0.5 size-4 accent-[#c4531a]" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium break-words">{t.title}</span>
                  <span className="block text-xs text-neutral-500">{t.context}</span>
                </span>
                {t.due && <span className={cn("text-xs whitespace-nowrap", t.urgent ? "font-semibold text-destructive" : "text-neutral-500")}>{t.due}</span>}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-semibold">
          {plan.tasks.length ? "Anything else" : "Your to-dos"} <span className="font-normal text-neutral-500">· at least {plan.minimum} in total</span>
        </legend>
        {rows.map((rowId, index) => (
          <div key={rowId} className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Input name="item" maxLength={500} defaultValue={plan.notes[rowId]?.text ?? ""} placeholder={`To-do ${index + 1}`} aria-label={`To-do ${index + 1}`} />
              {rows.length > 1 && (
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove" onClick={() => setRows((r) => r.filter((id) => id !== rowId))}>
                  <X className="size-4" />
                </Button>
              )}
            </div>
            {plan.projects.length > 0 || plan.clients.length > 0 ? (
              <select name="itemProject" aria-label="Link to a client or project" defaultValue={plan.notes[rowId]?.clientId ? `client:${plan.notes[rowId].clientId}` : ""} className="max-w-full cursor-pointer rounded-lg bg-transparent px-1 py-0.5 text-xs text-neutral-500 outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
                <option value="">Just a to-do</option>
                {plan.clients.length > 0 && (
                  <optgroup label="A to-do for a client">
                    {plan.clients.map((c) => (
                      <option key={c.id} value={`client:${c.id}`}>
                        For {c.label}
                      </option>
                    ))}
                  </optgroup>
                )}
                {plan.projects.length > 0 && (
                  <optgroup label="A task in a project">
                    {plan.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        Add as a task in {p.label}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            ) : (
              <input type="hidden" name="itemProject" value="" />
            )}
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => setRows((r) => [...r, Math.max(...r) + 1])}>
          <Plus className="size-4" />
          Add to-do
        </Button>
      </fieldset>

      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}

      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? "Saving…" : plan.submitted ? "Update today's plan" : "Start my day"}
      </Button>
    </form>
  );
}
