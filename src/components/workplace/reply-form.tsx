"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type State = { error?: string; ok?: boolean; message?: string } | undefined;

export function ReplyForm({ action, handler, status }: { action: (s: State, f: FormData) => Promise<State>; handler: boolean; status: string }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} onReset={(e) => e.preventDefault()} className="space-y-3">
      <Textarea name="body" rows={3} maxLength={5000} placeholder="Write a reply" aria-label="Reply" />
      {handler && (
        <label className="flex items-center gap-2 text-sm text-neutral-600">
          <input type="checkbox" name="internal" className="size-4 accent-[#c4531a]" /> Internal note (the requester won&apos;t see it)
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>Send reply</Button>
        {handler && status !== "IN_PROGRESS" && status !== "RESOLVED" && <Button type="submit" name="status" value="IN_PROGRESS" variant="outline" disabled={pending}>Mark in progress</Button>}
        {status !== "RESOLVED" ? (
          <Button type="submit" name="status" value="RESOLVED" variant="outline" disabled={pending}>Resolve</Button>
        ) : (
          <Button type="submit" name="status" value="OPEN" variant="outline" disabled={pending}>Reopen</Button>
        )}
      </div>
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
    </form>
  );
}
