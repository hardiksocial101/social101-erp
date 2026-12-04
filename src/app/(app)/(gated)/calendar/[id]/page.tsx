import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteEvent, saveNotes } from "@/app/actions/calendar";
import { ActionForm } from "@/components/agency/action-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EventForm } from "@/components/workplace/event-form";
import { MeetingNotes } from "@/components/workplace/meeting-notes";
import { requireModule } from "@/lib/access";
import { aiConfigured } from "@/lib/ai";
import { canEditEvent, canSeeEvent, googleCalendarLink } from "@/lib/calendar";
import { formatDateTime, formatTime } from "@/lib/date";
import { toIstInput } from "@/lib/ist";
import { peopleOptions, workClients } from "@/lib/pickers";
import { prisma } from "@/lib/prisma";

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireModule("calendar");
  const e = await prisma.calendarEvent.findUnique({
    where: { id: (await params).id },
    include: { owner: true, attendees: { include: { employee: { include: { user: { select: { email: true } } } } } } },
  });
  if (!e || !canSeeEvent(session, e)) notFound();
  const editable = canEditEvent(session, e);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link href="/calendar" className="eyebrow hover:underline">Calendar</Link>
        <h1 className="page-title mt-1 break-words">{e.title}</h1>
        <p className="text-sm text-neutral-500">
          {formatDateTime(e.startsAt)} – {formatTime(e.endsAt)} · {e.owner.firstName} {e.owner.lastName}
          {e.attendees.length > 0 && ` with ${e.attendees.map((a) => a.employee.firstName).join(", ")}`}
        </p>
        {e.location && <p className="text-sm text-neutral-500">{e.location}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {e.meetUrl ? (
          <Button nativeButton={false} render={<a href={e.meetUrl} target="_blank" rel="noreferrer noopener">Join Google Meet</a>} />
        ) : (
          <Button nativeButton={false} render={<a href="https://meet.google.com/new" target="_blank" rel="noreferrer noopener">Start a new Meet</a>} />
        )}
        <Button variant="outline" nativeButton={false} render={<a href={googleCalendarLink(e, e.attendees.map((a) => a.employee.user.email))} target="_blank" rel="noreferrer noopener">Add to Google Calendar</a>} />
      </div>
      {e.agenda && <Card><CardContent className="text-sm break-words whitespace-pre-wrap">{e.agenda}</CardContent></Card>}

      <Card>
        <CardHeader><CardTitle>Meeting notes</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <MeetingNotes eventId={e.id} summary={e.summary} hasTranscript={Boolean(e.transcript)} ai={aiConfigured()} clients={await workClients(session)} />
          <details>
            <summary className="cursor-pointer text-sm font-semibold text-primary">{e.transcript ? "Edit transcript and notes" : "Add a transcript or write notes"}</summary>
            <div className="mt-3">
              <ActionForm key={e.summary ?? ""} action={saveNotes.bind(null, e.id)} submit="Save" fields={[
                { name: "file", label: "Upload the transcript (.txt or .vtt)", type: "file", accept: ".txt,.vtt,.srt", wide: true },
                { name: "transcript", label: "Or paste it", type: "textarea", defaultValue: e.transcript ?? "" },
                { name: "summary", label: "Notes", type: "textarea", defaultValue: e.summary ?? "" },
              ]} />
            </div>
          </details>
        </CardContent>
      </Card>

      {editable && (
        <>
          <Card>
            <CardHeader><CardTitle>Change event</CardTitle></CardHeader>
            <CardContent>
              <EventForm eventId={e.id} people={await peopleOptions()} chooseOwner={false}
                values={{ title: e.title, kind: e.kind, startsAt: toIstInput(e.startsAt), endsAt: toIstInput(e.endsAt), location: e.location ?? "", meetUrl: e.meetUrl ?? "", agenda: e.agenda ?? "", isPrivate: e.isPrivate, ownerId: e.ownerId, attendees: e.attendees.map((a) => a.employeeId) }} />
            </CardContent>
          </Card>
          <form action={deleteEvent.bind(null, e.id)}><Button type="submit" variant="ghost" size="sm">Cancel this event</Button></form>
        </>
      )}
    </div>
  );
}
