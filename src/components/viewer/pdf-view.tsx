"use client";

import { useEffect, useRef, useState } from "react";

const MAX_PAGES = 60;

/** Draws a PDF's pages onto the screen itself, so phones show it too instead of downloading it. */
export function PdfView({ src }: { src: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ status: "loading" | "ready" | "failed"; pages?: number }>({ status: "loading" });

  useEffect(() => {
    const holder = box.current;
    if (!holder) return;
    let stopped = false;
    let close: (() => void) | undefined;
    (async () => {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      // Uploaded files aren't trusted, so the renderer is never allowed to evaluate code from them.
      const task = pdfjs.getDocument({ url: src, isEvalSupported: false });
      close = () => void task.destroy();
      const doc = await task.promise;
      const width = Math.min(holder.clientWidth - 24, 900);
      for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES) && !stopped; n++) {
        const page = await doc.getPage(n);
        const scale = width / page.getViewport({ scale: 1 }).width;
        const viewport = page.getViewport({ scale: scale * Math.min(window.devicePixelRatio || 1, 2) });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.style.width = `${width}px`;
        canvas.className = "mx-auto rounded-md bg-white shadow-sm";
        canvas.setAttribute("aria-label", `Page ${n}`);
        if (stopped) return;
        holder.appendChild(canvas);
        await page.render({ canvasContext: canvas.getContext("2d")!, viewport }).promise;
        if (!stopped) setState({ status: "ready", pages: doc.numPages });
      }
    })().catch((error) => {
      console.error("PDF could not be shown:", error);
      if (!stopped) setState({ status: "failed" });
    });
    return () => {
      stopped = true;
      close?.();
      holder.replaceChildren();
    };
  }, [src]);

  return (
    <div className="h-full overflow-auto p-3">
      {state.status === "loading" && <p role="status" className="p-6 text-center text-sm text-neutral-500">Opening…</p>}
      {state.status === "failed" && <p role="alert" className="p-6 text-center text-sm text-destructive">This PDF couldn&apos;t be shown here. Use Download above.</p>}
      <div ref={box} className="space-y-3" />
      {(state.pages ?? 0) > MAX_PAGES && <p className="p-3 text-center text-xs text-neutral-500">Showing the first {MAX_PAGES} of {state.pages} pages.</p>}
    </div>
  );
}
