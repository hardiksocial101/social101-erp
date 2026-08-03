"use client";

import { useActionState } from "react";
import { submitDailyReport } from "@/app/actions/reports";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function DailyReportForm({
  defaultSummary,
  defaultBlockers,
}: {
  defaultSummary?: string;
  defaultBlockers?: string;
}) {
  const [state, formAction, pending] = useActionState(submitDailyReport, undefined);

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="summary">What did you work on today?</Label>
        <Textarea id="summary" name="summary" required defaultValue={defaultSummary} rows={4} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="blockers">Blockers (optional)</Label>
        <Textarea id="blockers" name="blockers" defaultValue={defaultBlockers} rows={2} />
      </div>

      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}

      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : defaultSummary ? "Update report" : "Submit report"}
      </Button>
    </form>
  );
}
