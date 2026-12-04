import { Card, CardContent } from "@/components/ui/card";
import { EventForm } from "@/components/workplace/event-form";
import { requireModule } from "@/lib/access";
import { nextFullHour, toIstInput } from "@/lib/ist";
import { peopleOptions } from "@/lib/pickers";

export default async function NewEventPage({ searchParams }: { searchParams: Promise<{ who?: string }> }) {
  const session = await requireModule("calendar");
  const people = await peopleOptions();
  const who = (await searchParams).who;
  const chooseOwner = session.role === "ADMIN" || session.role === "HR";
  const start = nextFullHour();
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="page-title">New event</h1>
      <Card>
        <CardContent>
          <EventForm
            eventId={null}
            people={people}
            chooseOwner={chooseOwner}
            values={{ title: "", kind: "MEETING", startsAt: toIstInput(start), endsAt: toIstInput(new Date(start.getTime() + 30 * 60_000)), location: "", meetUrl: "", agenda: "", isPrivate: false, ownerId: people.some((p) => p.id === who) ? who! : session.employeeId, attendees: !chooseOwner && who && who !== session.employeeId ? [who] : [] }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
