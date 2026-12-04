import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { leaveBetween, shortRange } from "@/lib/availability";
import { dateOnly } from "@/lib/date";

/** Who is out today and in the next two weeks, for the dashboard. */
export async function AwayCard() {
  const today = dateOnly();
  const leave = await leaveBetween(today, new Date(today.getTime() + 14 * 86_400_000));
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">Who&apos;s away</CardTitle>
        <Link href="/availability" className="text-xs font-semibold text-primary hover:underline">Team calendar</Link>
      </CardHeader>
      <CardContent>
        {leave.length === 0 ? <p className="text-sm text-neutral-500">Everyone is in for the next two weeks.</p> : (
          <ul className="space-y-2 text-sm">
            {leave.slice(0, 8).map((l) => (
              <li key={l.id} className="flex flex-wrap justify-between gap-2">
                <span className="font-medium">{l.employee.firstName} {l.employee.lastName}</span>
                <span className={l.startDate <= today ? "font-semibold text-primary" : "text-neutral-500"}>{l.startDate <= today ? "Away today · " : ""}{shortRange(l.startDate, l.endDate)}</span>
              </li>
            ))}
            {leave.length > 8 && <li className="text-xs text-neutral-500">and {leave.length - 8} more</li>}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
