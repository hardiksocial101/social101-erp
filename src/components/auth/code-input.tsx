import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function CodeInput({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <Input
      id="code"
      name="code"
      required
      autoFocus
      autoComplete="one-time-code"
      maxLength={20}
      placeholder="123456"
      className={cn("h-12 text-center text-xl font-semibold tracking-[0.3em] tabular-nums", className)}
      {...props}
    />
  );
}
