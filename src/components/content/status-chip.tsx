import { STATUS_META, type PostStatus } from "@/lib/content";
import { cn } from "@/lib/utils";

export function StatusChip({ status, className }: { status: string; className?: string }) {
  const meta = STATUS_META[status as PostStatus] ?? STATUS_META.DRAFT;
  return (
    <span className={cn("inline-flex h-6 w-fit items-center rounded-full px-2.5 text-xs font-medium whitespace-nowrap", meta.chip, className)}>
      {meta.label}
    </span>
  );
}
