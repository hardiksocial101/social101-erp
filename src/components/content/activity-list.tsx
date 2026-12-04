import { formatDateTime } from "@/lib/date";
import { cn } from "@/lib/utils";

export type ActivityEntry = {
  id: string;
  kind: string;
  body: string;
  internal: boolean;
  clientName: string | null;
  authorName: string | null;
  createdAt: Date;
};

const KIND_NOTE: Record<string, string> = { APPROVED: "approved this", CHANGES: "asked for changes", REJECTED: "rejected this" };

/** The conversation on a post. `forClient` hides the team-only markers. */
export function ActivityList({ entries, forClient = false }: { entries: ActivityEntry[]; forClient?: boolean }) {
  if (entries.length === 0) return <p className="text-sm text-neutral-500">No comments yet.</p>;

  return (
    <ol className="space-y-3">
      {entries.map((e) =>
        e.kind === "STATUS" ? (
          <li key={e.id} className="text-xs text-neutral-500">
            <span className="font-medium text-neutral-700">{e.authorName ?? "Someone"}</span> · {e.body} ·{" "}
            {formatDateTime(e.createdAt)}
          </li>
        ) : (
          <li
            key={e.id}
            className={cn(
              "rounded-xl border p-3 text-sm",
              e.clientName ? "border-primary/25 bg-accent" : "bg-card"
            )}
          >
            <p className="mb-1 flex flex-wrap items-center gap-x-2 text-xs text-neutral-500">
              <span className="font-semibold text-neutral-900">{e.clientName ?? e.authorName ?? "Team"}</span>
              {e.clientName && !forClient && <span>(client)</span>}
              {KIND_NOTE[e.kind] && <span className="font-medium text-primary">{KIND_NOTE[e.kind]}</span>}
              {!forClient && !e.internal && !e.clientName && <span>· visible to client</span>}
              <span>· {formatDateTime(e.createdAt)}</span>
            </p>
            <p className="break-words whitespace-pre-wrap text-neutral-800">{e.body}</p>
          </li>
        )
      )}
    </ol>
  );
}
