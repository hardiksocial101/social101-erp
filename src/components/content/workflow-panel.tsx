"use client";

import { useActionState, useTransition } from "react";
import { deletePost, movePost, type PostStep } from "@/app/actions/content";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { bound } from "@/lib/bound-action";

const LABELS: Record<PostStep, string> = {
  submit: "Submit for internal review",
  send: "Send to client",
  return: "Return to draft",
  recall: "Pull back from client",
  reopen: "Reopen for edits",
  publish: "Mark as published",
  reject: "Reject",
  rework: "Rework as a draft",
};

const PRIMARY: PostStep[] = ["submit", "send", "publish", "rework"];

export function WorkflowPanel({
  postId,
  seenAt,
  steps,
  canDelete,
}: {
  postId: string;
  seenAt: number;
  steps: PostStep[];
  canDelete: boolean;
}) {
  const [state, action, pending] = useActionState(bound(movePost, postId, seenAt), undefined);
  const [deleting, startDelete] = useTransition();

  if (steps.length === 0 && !canDelete) {
    return <p className="text-sm text-neutral-500">Nothing for you to do on this post right now.</p>;
  }

  return (
    <div className="space-y-3">
      {steps.length > 0 && (
        <form action={action} key={seenAt} className="space-y-3">
          {steps.includes("publish") && <Input name="publishedUrl" placeholder="Link to the live post (optional)" aria-label="Link to the live post" />}
          <Textarea name="note" rows={2} maxLength={2000} placeholder={steps.includes("reject") ? "Add a note (team only). Needed if you reject." : "Add a note (optional, team only)"} aria-label="Note" />
          <div className="flex flex-wrap gap-2">
            {steps.map((step) => (
              <Button
                key={step}
                type="submit"
                name="step"
                value={step}
                disabled={pending}
                variant={step === "reject" ? "destructive" : PRIMARY.includes(step) ? "default" : "outline"}
              >
                {LABELS[step]}
              </Button>
            ))}
          </div>
        </form>
      )}
      {canDelete && (
        <Button
          variant="ghost"
          size="sm"
          disabled={deleting}
          onClick={() => {
            if (window.confirm("Delete this draft? This can't be undone.")) {
              startDelete(async () => void (await deletePost(postId)));
            }
          }}
        >
          Delete draft
        </Button>
      )}
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
    </div>
  );
}
