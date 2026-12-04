"use client";

import { useActionState } from "react";
import { planDays } from "@/app/actions/days";
import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { PostFormat } from "@/lib/content";
import { cn, humanize } from "@/lib/utils";

/** Wraps a list of days or clients with tick boxes and turns the ticked ones into draft posts. */
export function PlanDaysForm({ children, submit }: { children: React.ReactNode; submit: string }) {
  const [state, action, pending] = useActionState(planDays, undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      {children}
      <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-3 shadow-sm">
        <select name="format" aria-label="Format" className={cn(selectClass, "w-40")}>{PostFormat.map((f) => <option key={f} value={f}>{humanize(f)}</option>)}</select>
        <Button type="submit" disabled={pending}>{pending ? "Adding…" : submit}</Button>
        {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
        {state?.ok && <p role="status" className="text-sm text-success">{state.message}</p>}
      </div>
    </form>
  );
}
