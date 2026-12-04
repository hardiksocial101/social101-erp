"use client";

import { useActionState } from "react";
import { apply } from "@/app/actions/hiring";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { bound } from "@/lib/bound-action";

export function ApplyForm({ slug, ticket }: { slug: string; ticket: string }) {
  const [state, action, pending] = useActionState(bound(apply, slug), undefined);
  if (state?.ok) return <p role="status" className="py-6 text-center font-semibold text-success">{state.message}</p>;
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-3">
      <h2 className="text-lg font-semibold">Apply</h2>
      <input type="hidden" name="ticket" value={ticket} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input name="name" required placeholder="Full name" aria-label="Full name" autoComplete="name" />
        <Input name="email" type="email" required placeholder="Email" aria-label="Email" autoComplete="email" />
        <Input name="phone" placeholder="Phone" aria-label="Phone" autoComplete="tel" />
        <Input name="portfolioUrl" placeholder="Portfolio link (https://…)" aria-label="Portfolio link" />
      </div>
      <Textarea name="message" rows={4} placeholder="Why you?" aria-label="Message" />
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Resume (PDF or Word, up to 2 MB)</span>
        <input type="file" name="resume" required accept=".pdf,.docx" className="max-w-full text-sm" />
      </label>
      {/* Hidden from people; catches bots. */}
      <input name="company_website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" size="lg" disabled={pending}>{pending ? "Sending…" : "Send application"}</Button>
      <p className="text-xs text-neutral-500">We use your details only to consider this application.</p>
    </form>
  );
}
