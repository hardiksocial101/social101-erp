"use client";

import { useActionState, useSyncExternalStore } from "react";
import { respondToPost } from "@/app/actions/review";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { bound } from "@/lib/bound-action";

// The reviewer's name is remembered in their own browser, purely so they don't retype it.
const KEY = "review-name";
let memory = "";
const listeners = new Set<() => void>();

function readName() {
  try {
    return window.localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

function writeName(value: string) {
  memory = value;
  try {
    window.localStorage.setItem(KEY, value);
  } catch {
    // Storage can be blocked; the in-memory copy still works.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function ReviewResponse({
  token,
  postId,
  version,
  awaiting,
  revisionsLeft,
}: {
  token: string;
  postId: string;
  version: number;
  awaiting: boolean;
  revisionsLeft: number;
}) {
  const [state, action, pending] = useActionState(bound(respondToPost, token, postId, version), undefined);
  const name = useSyncExternalStore(subscribe, readName, () => "");

  return (
    // onReset keeps what was typed when something needs fixing.
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-3 border-t pt-4">
      <Input
        name="name"
        required
        maxLength={80}
        value={name}
        onChange={(e) => writeName(e.target.value)}
        placeholder="Your name"
        aria-label="Your name"
        autoComplete="name"
      />
      <Textarea
        name="note"
        rows={3}
        maxLength={2000}
        aria-label="Your comment"
        placeholder={awaiting ? "Comments or the changes you'd like" : "Leave a comment"}
      />
      <div className="flex flex-wrap gap-2">
        {awaiting && (
          <>
            <Button type="submit" name="decision" value="approve" size="lg" disabled={pending}>
              Approve
            </Button>
            <Button type="submit" name="decision" value="changes" size="lg" variant="outline" disabled={pending || revisionsLeft === 0}>
              Request changes
            </Button>
            <Button
              type="submit"
              name="decision"
              value="reject"
              size="lg"
              variant="destructive"
              disabled={pending}
              onClick={(e) => {
                if (!window.confirm("Reject this post? It won't be published unless the team prepares it again.")) e.preventDefault();
              }}
            >
              Reject
            </Button>
          </>
        )}
        <Button type="submit" name="decision" value="comment" size="lg" variant="ghost" disabled={pending}>
          Comment only
        </Button>
      </div>
      {awaiting && (
        <p className="text-xs text-neutral-500">
          {revisionsLeft > 0
            ? `${revisionsLeft} revision ${revisionsLeft === 1 ? "round" : "rounds"} left for this post.`
            : "All revision rounds for this post have been used. Please contact your account manager for further changes."}
        </p>
      )}
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm font-medium text-success">Thank you. Your response has been recorded.</p>}
    </form>
  );
}
