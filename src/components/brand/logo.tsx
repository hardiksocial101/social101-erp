import { cn } from "@/lib/utils";

/** The "social ⓘ101" wordmark. Inherits text colour, so it works on cream and espresso. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 text-xl font-bold tracking-tight", className)}>
      social
      <span className="grid size-[1.7em] place-items-center rounded-full bg-[#ef611b] text-[0.72em] font-extrabold text-white">
        101
      </span>
    </span>
  );
}
