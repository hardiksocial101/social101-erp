"use client";

import { FileLink } from "@/components/viewer/file-link";
import { useActionState, useTransition } from "react";
import { ImagePlus, X } from "lucide-react";
import { addImage, removeImage } from "@/app/actions/content";
import { Button } from "@/components/ui/button";
import { bound } from "@/lib/bound-action";

type Media = { id: string; fileName: string };

export function MediaManager({ postId, media, editable }: { postId: string; media: Media[]; editable: boolean }) {
  const [state, action, uploading] = useActionState(bound(addImage, postId), undefined);
  const [removing, startRemove] = useTransition();

  return (
    <div className="space-y-4">
      {media.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {media.map((m) => (
            <li key={m.id} className="group relative overflow-hidden rounded-xl border bg-muted">
              <FileLink href={`/api/media/${m.id}`} mime="image/*" name={m.fileName} className="block">
                {/* Private images: served through an access check, so the Next image optimiser is not used. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/media/${m.id}`} alt={m.fileName} className="aspect-square w-full object-cover" />
              </FileLink>
              {editable && (
                <button
                  type="button"
                  aria-label={`Remove ${m.fileName}`}
                  disabled={removing}
                  onClick={() => startRemove(async () => void (await removeImage(postId, m.id)))}
                  className="absolute top-2 right-2 grid size-7 cursor-pointer place-items-center rounded-full bg-neutral-950/70 text-white hover:bg-neutral-950 disabled:opacity-50"
                >
                  <X className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-neutral-500">No images yet.</p>
      )}

      {editable && (
        <form action={action} key={media.length} className="flex flex-wrap items-center gap-3">
          <input
            type="file"
            name="image"
            required
            accept="image/png,image/jpeg,image/gif,image/webp"
            aria-label="Choose an image"
            className="max-w-full text-sm text-neutral-600 file:mr-3 file:cursor-pointer file:rounded-full file:border file:border-input file:bg-card file:px-4 file:py-1.5 file:text-sm file:font-medium hover:file:bg-accent"
          />
          <Button type="submit" variant="outline" disabled={uploading}>
            <ImagePlus />
            {uploading ? "Uploading…" : "Add image"}
          </Button>
          <span className="text-xs text-neutral-500">PNG, JPG, GIF or WebP, up to 4 MB</span>
        </form>
      )}
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
    </div>
  );
}
