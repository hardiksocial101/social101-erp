"use client";

import { useActionState } from "react";
import { addPostComment } from "@/app/actions/content";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { bound } from "@/lib/bound-action";

export function CommentForm({ postId, canMessageClient }: { postId: string; canMessageClient: boolean }) {
  const [state, action, pending] = useActionState(bound(addPostComment, postId), undefined);

  return (
    <form action={action} className="space-y-3">
      <Textarea name="body" rows={3} required maxLength={2000} placeholder="Write to your team…" aria-label="Comment" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        {canMessageClient ? (
          <label className="flex cursor-pointer items-center gap-2 text-sm text-neutral-600">
            <input type="checkbox" name="showClient" className="size-4 accent-[#c4531a]" />
            Show this to the client
          </label>
        ) : (
          <span className="text-xs text-neutral-500">Only your team sees this.</span>
        )}
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Posting…" : "Post"}
        </Button>
      </div>
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
    </form>
  );
}
