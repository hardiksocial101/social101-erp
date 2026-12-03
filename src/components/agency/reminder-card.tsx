import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { remindersFor } from "@/lib/reminders";
import { cn } from "@/lib/utils";

export async function ReminderCard({ employeeId }: { employeeId: string }) {
  const reminders = await remindersFor(employeeId);
  if (reminders.length === 0) return null;
  return (
    <Card className="ring-primary/30">
      <CardHeader><CardTitle>Client commitments ({reminders.length})</CardTitle></CardHeader>
      <CardContent>
        <ul className="max-h-72 divide-y overflow-y-auto">
          {reminders.map((r, i) => (
            <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <div className="min-w-0">
                <Link href={r.link} className="font-medium hover:underline">{r.title}</Link>
                <p className="text-xs text-neutral-500">{r.detail}</p>
              </div>
              <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", r.overdue ? "bg-[#fbe4e1] text-destructive" : "bg-[#fbf0d9] text-warning")}>
                {r.overdue ? "Overdue" : "Due soon"}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
