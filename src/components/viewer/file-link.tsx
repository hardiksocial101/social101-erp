"use client";

import { useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Download, ExternalLink, X } from "lucide-react";
import { MediaFrame } from "@/components/viewer/media-frame";
import { viewOf } from "@/lib/media";

const action = "grid size-9 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-accent";

/**
 * A link that opens PDFs, images and videos in a viewer on the same screen. What can't be shown
 * (a web page, a Word file) behaves as an ordinary link.
 */
export function FileLink({ href, mime, name, className, children }: { href: string; mime?: string | null; name: string; className?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const view = viewOf(href, mime);
  if (!view) return <a href={href} target="_blank" rel="noreferrer noopener" className={className}>{children}</a>;
  const stored = href.startsWith("/");

  return (
    <>
      <a
        href={href}
        className={className}
        onClick={(e) => {
          // Holding a modifier still opens a new tab, as links normally do.
          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
          e.preventDefault();
          setOpen(true);
        }}
      >
        {children}
      </a>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-[60] bg-neutral-950/60" />
          <Dialog.Popup className="fixed inset-2 z-[61] mx-auto flex max-w-5xl flex-col overflow-hidden rounded-2xl bg-popover text-popover-foreground shadow-2xl outline-none sm:inset-6">
            <div className="flex items-center gap-1 border-b px-3 py-2">
              <Dialog.Title className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</Dialog.Title>
              {stored ? (
                <a href={`${href}${href.includes("?") ? "&" : "?"}download=1`} download aria-label="Download a copy" title="Download a copy" className={action}><Download className="size-4" /></a>
              ) : (
                <a href={href} target="_blank" rel="noreferrer noopener" aria-label="Open in a new tab" title="Open in a new tab" className={action}><ExternalLink className="size-4" /></a>
              )}
              <Dialog.Close aria-label="Close" className={action}><X className="size-4" /></Dialog.Close>
            </div>
            <div className="min-h-0 flex-1"><MediaFrame view={view} title={name} /></div>
            {view.type === "frame" && <p className="border-t px-3 py-1.5 text-xs text-neutral-500">Blank or asking you to sign in? The file isn&apos;t shared for viewing. Open it in a new tab.</p>}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
