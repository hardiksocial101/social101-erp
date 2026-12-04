"use client";

import { useActionState, useState, useTransition } from "react";
import { Check, Copy } from "lucide-react";
import { createReviewLink, extendReviewLink, revokeReviewLink, updateApprovalRules } from "@/app/actions/content";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bound } from "@/lib/bound-action";

type LinkRow = { id: string; label: string; token: string; created: string; expires: string | null; expired: boolean; used: string | null };

export function ClientApprovals({
  clientId,
  links,
  maxRevisionRounds,
  reviewWindowHours,
}: {
  clientId: string;
  links: LinkRow[];
  maxRevisionRounds: number;
  reviewWindowHours: number;
}) {
  const [linkState, linkAction, creating] = useActionState(bound(createReviewLink, clientId), undefined);
  const [ruleState, ruleAction, saving] = useActionState(bound(updateApprovalRules, clientId), undefined);
  const [revoking, startRevoke] = useTransition();
  const [copied, setCopied] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState<string | null>(null);

  async function copy(link: LinkRow) {
    const url = `${window.location.origin}/review/${link.token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(link.id);
      setCopyFailed(null);
    } catch {
      setCopyFailed(url);
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <p className="text-sm text-neutral-500">
          Anyone with a link can see this client&apos;s shared posts and approve them. A link lasts 90 days unless you extend it. Switch it off if it reaches the wrong person.
        </p>
        {links.length > 0 && (
          <ul className="space-y-2">
            {links.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm">
                <div>
                  <p className="font-medium">{l.label}</p>
                  <p className="text-xs text-neutral-500">
                    Created {l.created} · {l.used ? `last opened ${l.used}` : "not opened yet"}
                    {l.expires && <span className={l.expired ? "block font-semibold text-destructive" : "block"}>{l.expired ? "Ran out on" : "Works until"} {l.expires}</span>}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={revoking} onClick={() => startRevoke(async () => void (await extendReviewLink(clientId, l.id)))}>
                    Extend 90 days
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => copy(l)}>
                    {copied === l.id ? <Check /> : <Copy />}
                    {copied === l.id ? "Copied" : "Copy link"}
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={revoking}
                    onClick={() => {
                      if (window.confirm("Switch this link off? The client will no longer be able to open it.")) {
                        startRevoke(async () => void (await revokeReviewLink(clientId, l.id)));
                      }
                    }}
                  >
                    Switch off
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {copyFailed && <p className="text-xs break-all text-neutral-600">Copy this link: {copyFailed}</p>}
        <form action={linkAction} key={links.length} className="flex flex-wrap gap-2">
          <Input name="label" maxLength={80} placeholder="Who is it for? e.g. Marketing head" aria-label="Link name" className="max-w-xs" />
          <Button type="submit" disabled={creating}>
            {creating ? "Creating…" : "Create review link"}
          </Button>
        </form>
        {linkState?.error && <p role="alert" className="text-sm text-destructive">{linkState.error}</p>}
      </div>

      <form action={ruleAction} onReset={(e) => e.preventDefault()} className="flex flex-wrap items-end gap-4 border-t pt-4">
        <div className="space-y-2">
          <Label htmlFor="maxRevisionRounds">Revision rounds per post</Label>
          <Input id="maxRevisionRounds" name="maxRevisionRounds" type="number" min={0} max={10} required defaultValue={maxRevisionRounds} className="w-44" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="reviewWindowHours">Hours to review each round</Label>
          <Input id="reviewWindowHours" name="reviewWindowHours" type="number" min={1} max={720} required defaultValue={reviewWindowHours} className="w-44" />
        </div>
        <Button type="submit" variant="outline" disabled={saving}>
          {saving ? "Saving…" : "Save rules"}
        </Button>
        {ruleState?.ok && <p role="status" className="text-sm text-success">Saved.</p>}
        {ruleState?.error && <p role="alert" className="text-sm text-destructive">{ruleState.error}</p>}
        <p className="w-full text-xs text-neutral-500">A missed deadline never approves a post. It is only marked overdue.</p>
      </form>
    </div>
  );
}
