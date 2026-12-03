"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

export function BackupCodes({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="space-y-3">
      <p className="text-sm text-neutral-600">
        Save these recovery codes somewhere safe. Each works once if you lose your phone. <strong>They won&apos;t be shown again.</strong>
      </p>
      <ul className="grid grid-cols-2 gap-2 rounded-2xl border bg-card p-4 font-mono text-sm">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(codes.join("\n"));
            setCopied(true);
          } catch {
            setCopied(false);
          }
        }}
      >
        {copied ? <Check /> : <Copy />}
        {copied ? "Copied" : "Copy codes"}
      </Button>
    </div>
  );
}
