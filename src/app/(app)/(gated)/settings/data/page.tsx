import Link from "next/link";
import { EncryptForm } from "@/components/settings/data-form";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/dal";
import { dataKeyStatus } from "@/lib/data-key";
import { formatDateTime } from "@/lib/date";

export default async function DataProtectionPage() {
  await requireRole(["ADMIN"]);
  const s = await dataKeyStatus();
  const total = s.counts.reduce((t, c) => t + c.total, 0);
  const done = s.counts.reduce((t, c) => t + c.done, 0);
  const on = Boolean(s.activeId);
  const newKey = on && s.keyInSettings && s.keyInSettings !== s.activeId;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link href="/settings" className="eyebrow hover:underline">Settings</Link>
        <h1 className="page-title mt-1">Data protection</h1>
        <p className="text-sm text-neutral-500">Salaries, payslips, issued letters, payment details, saved logins and sensitive files can be encrypted with a key that is kept only in the hosting settings. A copy of the database alone then shows none of them.</p>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex flex-wrap items-center gap-2">Encryption <Badge variant={on && done === total ? "default" : "outline"}>{!on ? "Off" : done === total ? "On" : "Needs finishing"}</Badge></CardTitle></CardHeader>
        <CardContent className="space-y-4 text-sm">
          {s.unreadable > 0 && <p role="alert" className="font-semibold text-destructive">{s.unreadable} protected {s.unreadable === 1 ? "item" : "items"} can&apos;t be opened with the keys in the hosting settings. Put the earlier DATA_KEY or SESSION_SECRET back before doing anything else.</p>}
          {s.keyGiven && !s.keyInSettings && <p role="alert" className="font-semibold text-destructive">DATA_KEY is set but isn&apos;t 32 bytes written in base64.</p>}
          {on && !s.activeKnown && <p role="alert" className="font-semibold text-destructive">Encryption is on with key {s.activeId}, but that key is missing from the hosting settings. Nothing sensitive can be saved or opened until it is back.</p>}
          {s.since && <p>On since {formatDateTime(s.since)}, using key <span className="font-mono">{s.activeId}</span>.</p>}
          <ul className="divide-y">
            {s.counts.map((c) => (
              <li key={c.label} className="flex justify-between gap-3 py-1.5"><span>{c.label}</span><span className="tabular-nums text-neutral-500">{c.total === 0 ? "none yet" : `${c.done} of ${c.total} under the key in settings`}</span></li>
            ))}
          </ul>
          {!s.keyInSettings ? (
            <div className="space-y-2 border-t pt-4">
              <p className="font-semibold">To switch it on</p>
              <ol className="list-decimal space-y-1 pl-5">
                <li>On your own computer, make a key. This copies it without showing it: <span className="font-mono text-xs break-all">openssl rand -base64 32 | tr -d &apos;\n&apos; | pbcopy</span></li>
                <li>Save it in a password manager. <strong>If it is lost, everything encrypted with it is gone for good.</strong></li>
                <li>In Hostinger add it as DATA_KEY, then redeploy.</li>
                <li>Come back to this page and switch encryption on.</li>
              </ol>
            </div>
          ) : (
            s.unreadable === 0 && (!on || newKey || done < total) && (
              <div className="space-y-3 border-t pt-4">
                {newKey && <p>A new key is in the settings. Keep the old one as DATA_KEY_PREVIOUS until this finishes.</p>}
                <EncryptForm label={!on ? "Switch encryption on" : newKey ? "Move everything to the new key" : "Encrypt the rest"} />
              </div>
            )
          )}
          {on && done === total && s.keyInSettings === s.activeId && (
            <p className="border-t pt-4 text-neutral-600">Nothing encrypted depends on SESSION_SECRET any more, so it can be replaced in the hosting settings. Everyone, clients included, then signs in again. Keep DATA_KEY as it is.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
