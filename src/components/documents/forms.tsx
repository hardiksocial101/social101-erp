"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import type { DocumentState } from "@/app/actions/documents";
import { acknowledge, issueDocument, markViewed } from "@/app/actions/documents";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORY_LABEL, DocumentCategory, LETTER_FIELDS } from "@/lib/documents";
import { bound } from "@/lib/bound-action";

export function DocumentForm({
  action,
  values,
  submitLabel,
}: {
  action: (state: DocumentState, formData: FormData) => Promise<DocumentState>;
  values?: { title: string; category: string; description: string; body: string; videoUrl: string; requiresAck: boolean; forNewStaff: boolean; fileName: string | null };
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);

  return (
    <form action={formAction} onReset={(e) => e.preventDefault()} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <div className="space-y-2">
          <Label htmlFor="title">Title</Label>
          <Input id="title" name="title" required maxLength={200} defaultValue={values?.title} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="category">Type</Label>
          <Select name="category" items={CATEGORY_LABEL} defaultValue={values?.category ?? "SOP"}>
            <SelectTrigger id="category" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DocumentCategory.map((c) => (
                <SelectItem key={c} value={c}>
                  {CATEGORY_LABEL[c]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="description">Short description (optional)</Label>
        <Input id="description" name="description" maxLength={2000} defaultValue={values?.description} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="body">Text (letters and SOPs)</Label>
        <Textarea id="body" name="body" rows={10} defaultValue={values?.body} />
        <p className="text-xs text-neutral-500">
          Letters can use: {LETTER_FIELDS.map((f) => `{{${f}}}`).join(" ")}
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="videoUrl">Video link (YouTube, Drive or Loom)</Label>
        <Input id="videoUrl" name="videoUrl" placeholder="https://…" defaultValue={values?.videoUrl} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="file">{values?.fileName ? `Replace the attached file (${values.fileName})` : "Attach a file (optional)"}</Label>
        <input id="file" type="file" name="file" accept=".pdf,.docx,.xlsx,.pptx,.png,.jpg,.jpeg" className="block max-w-full text-sm text-neutral-600 file:mr-3 file:cursor-pointer file:rounded-full file:border file:border-input file:bg-card file:px-4 file:py-1.5 file:text-sm file:font-medium" />
        <p className="text-xs text-neutral-500">PDF, Word, Excel, PowerPoint or image, up to 4 MB.</p>
      </div>
      <div className="flex flex-wrap gap-5 text-sm">
        <label className="flex cursor-pointer items-center gap-2">
          <input type="checkbox" name="requiresAck" defaultChecked={values?.requiresAck ?? true} className="size-4 accent-[#c4531a]" />
          Ask staff to acknowledge it
        </label>
        <label className="flex cursor-pointer items-center gap-2">
          <input type="checkbox" name="forNewStaff" defaultChecked={values?.forNewStaff ?? false} className="size-4 accent-[#c4531a]" />
          Issue automatically to every new employee
        </label>
      </div>
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.message && <p role="status" className="text-sm text-success">{state.message}</p>}
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : submitLabel}</Button>
    </form>
  );
}

export function IssueForm({ documentId, people }: { documentId: string; people: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(bound(issueDocument, documentId), undefined);
  const [everyone, setEveryone] = useState(false);

  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-3">
      <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
        <input type="checkbox" name="everyone" checked={everyone} onChange={(e) => setEveryone(e.target.checked)} className="size-4 accent-[#c4531a]" />
        Everyone currently employed
      </label>
      {!everyone && (
        <div className="grid max-h-48 gap-1 overflow-y-auto rounded-xl border p-3 sm:grid-cols-2">
          {people.map((p) => (
            <label key={p.id} className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" name="employeeIds" value={p.id} className="size-4 accent-[#c4531a]" />
              {p.name}
            </label>
          ))}
        </div>
      )}
      <p className="text-xs text-neutral-500">
        In letters, missing details show as blank lines. Set the signatory under Settings and each salary under Payroll first.
      </p>
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.message && <p role="status" className="text-sm text-success">{state.message}</p>}
      <Button type="submit" disabled={pending}>{pending ? "Issuing…" : "Issue"}</Button>
    </form>
  );
}

export function Acknowledge({ issueId, own, needed }: { issueId: string; own: boolean; needed: boolean }) {
  const [busy, start] = useTransition();
  useEffect(() => {
    if (own) void markViewed(issueId);
  }, [issueId, own]);

  if (!own || !needed) return null;
  return (
    <Button size="lg" disabled={busy} className="print:hidden" onClick={() => start(async () => void (await acknowledge(issueId)))}>
      I have read and understood this
    </Button>
  );
}
