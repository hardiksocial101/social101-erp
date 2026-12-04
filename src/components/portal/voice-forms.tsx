"use client";

import { useActionState } from "react";
import { replyAsClient, submitClientTicket, submitRating, type VoiceState } from "@/app/actions/client-voice";
import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RATING_FACES } from "@/lib/ratings";
import { bound } from "@/lib/bound-action";

function Feedback({ state }: { state: VoiceState }) {
  if (state?.error) return <p role="alert" className="text-sm text-destructive">{state.error}</p>;
  if (state?.ok) return <p role="status" className="text-sm font-medium text-success">{state.message}</p>;
  return null;
}

function Meter({ name, label, required }: { name: string; label: string; required?: boolean }) {
  return (
    <fieldset className="flex flex-wrap items-center justify-between gap-2">
      <legend className="float-left text-sm font-medium">{label}</legend>
      <div className="flex gap-1">
        {RATING_FACES.map((face, i) => (
          <label key={i} title={`${i + 1} of 5`} className="grid size-10 cursor-pointer place-items-center rounded-xl border border-input bg-card text-lg grayscale has-checked:border-primary has-checked:bg-accent has-checked:grayscale-0 has-focus-visible:ring-3 has-focus-visible:ring-ring/40">
            <input type="radio" name={name} value={i + 1} required={required} className="sr-only" aria-label={`${label}: ${i + 1} of 5`} />
            {face}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function RatingForm({ token, fields }: { token: string | null; fields: { key: string; label: string }[] }) {
  const [state, action, pending] = useActionState(bound(submitRating, token), undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-3">
      {token && <Input name="name" required maxLength={80} placeholder="Your name" aria-label="Your name" />}
      {fields.map((f) => <Meter key={f.key} name={f.key} label={f.label} />)}
      <Meter name="overall" label="Overall performance" required />
      <Textarea name="comment" rows={2} maxLength={2000} placeholder="Anything we should know? (optional)" aria-label="Comment" />
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>Send rating</Button>
    </form>
  );
}

export function ClientSupportForm({ token }: { token: string | null }) {
  const [state, action, pending] = useActionState(bound(submitClientTicket, token), undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-3">
      {token && <Input name="name" required maxLength={80} placeholder="Your name" aria-label="Your name" />}
      <div className="grid gap-3 sm:grid-cols-2">
        <select name="audience" aria-label="Send to" className={selectClass} defaultValue="STRATEGIST">
          <option value="STRATEGIST">To my strategist</option>
          <option value="TEAM_LEADER">To the team leader</option>
          <option value="CEO">To the CEO</option>
        </select>
        <select name="category" aria-label="Type" className={selectClass} defaultValue="REQUEST">
          <option value="REQUEST">Request</option>
          <option value="QUESTION">Question</option>
          <option value="COMPLAINT">Complaint</option>
          <option value="BILLING">Billing</option>
        </select>
      </div>
      <Input name="subject" required maxLength={150} placeholder="Subject" aria-label="Subject" />
      <Textarea name="body" required rows={3} maxLength={5000} placeholder="Tell us more" aria-label="Details" />
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>Send</Button>
    </form>
  );
}

export function ClientReplyForm({ ticketId }: { ticketId: string }) {
  const [state, action, pending] = useActionState(bound(replyAsClient, ticketId), undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-2">
      <Textarea name="body" required rows={3} maxLength={5000} placeholder="Reply" aria-label="Reply" />
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>Send reply</Button>
    </form>
  );
}
