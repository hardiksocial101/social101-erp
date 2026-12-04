"use client";

import { useActionState } from "react";
import type { FormResult } from "@/components/agency/action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function AppraisalForm({ action, adjustment, comments, shared }: { action: (s: FormResult, f: FormData) => Promise<FormResult>; adjustment: number; comments: string; shared: boolean }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} onReset={(e) => e.preventDefault()} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="adjustment">Adjust the score (−20 to +20)</Label>
        <Input id="adjustment" name="adjustment" type="number" min={-20} max={20} step={1} defaultValue={adjustment} className="w-28" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="comments">Comments, strengths and what to work on</Label>
        <Textarea id="comments" name="comments" rows={5} defaultValue={comments} />
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="share" defaultChecked={shared} className="size-4 accent-[#c4531a]" />Share with them</label>
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm text-success">{state.message}</p>}
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save appraisal"}</Button>
    </form>
  );
}
