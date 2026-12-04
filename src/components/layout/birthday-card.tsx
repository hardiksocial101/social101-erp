import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { upcomingBirthdays } from "@/lib/birthdays";
import { dateOnly } from "@/lib/date";

/** Birthdays in the next month, for the dashboard. */
export async function BirthdayCard() {
  const list = await upcomingBirthdays(30);
  if (!list.length) return null;
  const today = dateOnly().getTime();
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Birthdays</CardTitle></CardHeader>
      <CardContent>
        <ul className="space-y-2 text-sm">
          {list.slice(0, 6).map((b) => (
            <li key={`${b.id}${b.date.getTime()}`} className="flex justify-between gap-3">
              <span className="font-medium">🎂 {b.firstName} {b.lastName}</span>
              <span className={b.date.getTime() === today ? "font-semibold text-primary" : "text-neutral-500"}>
                {b.date.getTime() === today ? "Today" : b.date.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
