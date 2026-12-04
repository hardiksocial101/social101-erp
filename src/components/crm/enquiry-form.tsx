"use client";

import { useActionState, useEffect } from "react";
import { publicEnquiry } from "@/app/actions/crm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SERVICE_LABEL, Service } from "@/lib/agency";

export function EnquiryForm({ tracking, ticket }: { tracking: Record<string, string>; ticket: string }) {
  const [state, action, pending] = useActionState(publicEnquiry, undefined);

  // Tells a page that embeds this form, so it can count the conversion for ads.
  useEffect(() => {
    if (state?.ok && window.parent !== window) window.parent.postMessage({ type: "social101-lead" }, "*");
  }, [state?.ok]);

  if (state?.ok) {
    return <p role="status" className="rounded-2xl border bg-card p-6 text-center font-medium">Thank you. We&apos;ve got your enquiry and will be in touch soon.</p>;
  }
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-3">
      {Object.entries(tracking).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <input type="hidden" name="ticket" value={ticket} />
      <input name="company_website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px]" />
      <Input name="name" required placeholder="Your name" aria-label="Your name" autoComplete="name" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input name="phone" type="tel" placeholder="Phone" aria-label="Phone" autoComplete="tel" />
        <Input name="email" type="email" placeholder="Email" aria-label="Email" autoComplete="email" />
        <Input name="company" placeholder="Company or brand" aria-label="Company or brand" autoComplete="organization" />
        <Input name="city" placeholder="City" aria-label="City" autoComplete="address-level2" />
      </div>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-2 text-sm font-medium">What can we help with?</legend>
        {Service.map((s) => (
          <label key={s} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-input bg-card px-3 py-1.5 text-sm has-checked:border-primary has-checked:bg-accent">
            <input type="checkbox" name="services" value={s} className="size-3.5 accent-[#c4531a]" />{SERVICE_LABEL[s]}
          </label>
        ))}
      </fieldset>
      <Input name="budget" placeholder="Monthly budget (optional)" aria-label="Monthly budget" />
      <Textarea name="message" rows={3} placeholder="Tell us a little about it" aria-label="Message" />
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" size="lg" disabled={pending} className="w-full">{pending ? "Sending…" : "Send enquiry"}</Button>
      <p className="text-center text-xs text-neutral-500">We use these details only to reply to your enquiry.</p>
    </form>
  );
}
