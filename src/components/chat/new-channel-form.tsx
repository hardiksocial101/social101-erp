"use client";

import { useActionState, useState } from "react";
import { createChannel } from "@/app/actions/chat";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function NewChannelForm({ people }: { people: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(createChannel, undefined);
  const [isPrivate, setPrivate] = useState(false);

  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="name">Channel name</Label>
        <Input id="name" name="name" required maxLength={50} placeholder="design-team" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="topic">What is it for? (optional)</Label>
        <Input id="topic" name="topic" maxLength={200} />
      </div>
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" name="private" checked={isPrivate} onChange={(e) => setPrivate(e.target.checked)} className="size-4 accent-[#c4531a]" />
        Private: only the people I add can see it
      </label>
      {isPrivate && (
        <fieldset className="max-h-48 space-y-1 overflow-y-auto rounded-xl border p-3">
          <legend className="px-1 text-xs font-semibold">Members</legend>
          {people.map((p) => (
            <label key={p.id} className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" name="memberIds" value={p.id} className="size-4 accent-[#c4531a]" />
              {p.name}
            </label>
          ))}
        </fieldset>
      )}
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" disabled={pending}>
        {pending ? "Creating…" : "Create channel"}
      </Button>
    </form>
  );
}
