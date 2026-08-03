"use client";

import { useActionState } from "react";
import { submitWeeklyReport } from "@/app/actions/reports";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function WeeklyReportForm({ defaultSummary }: { defaultSummary?: string }) {
  const [state, formAction, pending] = useActionState(submitWeeklyReport, undefined);

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="summary">Summarize this week&apos;s work</Label>
        <Textarea id="summary" name="summary" required defaultValue={defaultSummary} rows={5} />
      </div>

      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}

      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : defaultSummary ? "Update weekly report" : "Submit weekly report"}
      </Button>
    </form>
  );
}
