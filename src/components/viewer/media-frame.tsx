"use client";

import { PdfView } from "@/components/viewer/pdf-view";
import type { View } from "@/lib/media";
import { cn } from "@/lib/utils";

/** Shows one file or embedded link, filling the space it is given. */
export function MediaFrame({ view, title, className }: { view: View; title: string; className?: string }) {
  if (view.type === "pdf") return <div className={cn("h-full w-full bg-muted", className)}><PdfView key={view.src} src={view.src} /></div>;
  if (view.type === "image") {
    return (
      <div className={cn("grid h-full w-full place-items-center overflow-auto bg-muted p-3", className)}>
        {/* Private files sit behind an access check, so the Next image optimiser is not used. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={view.src} alt={title} className="max-h-full max-w-full object-contain" />
      </div>
    );
  }
  if (view.type === "video") return <video src={view.src} controls playsInline preload="metadata" className={cn("h-full w-full bg-black", className)} />;
  return (
    <iframe
      src={view.src}
      title={title}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      allowFullScreen
      sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation allow-forms"
      referrerPolicy="strict-origin-when-cross-origin"
      className={cn("h-full w-full bg-muted", className)}
    />
  );
}
