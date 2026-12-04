import type { Role } from "@/lib/session";

type Event = { ownerId: string; isPrivate: boolean; attendees: { employeeId: string }[] };

/** The owner and invitees see everything; admins also see events not marked private. */
export function canSeeEvent(actor: { employeeId: string; role: Role }, event: Event) {
  if (event.ownerId === actor.employeeId || event.attendees.some((a) => a.employeeId === actor.employeeId)) return true;
  return actor.role === "ADMIN" && !event.isPrivate;
}

export function canEditEvent(actor: { employeeId: string; role: Role }, event: Event) {
  return event.ownerId === actor.employeeId || (actor.role === "ADMIN" && !event.isPrivate);
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export function googleCalendarLink(e: { title: string; startsAt: Date; endsAt: Date; location: string | null; agenda: string | null }, guests: string[]) {
  const q = new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: `${stamp(e.startsAt)}/${stamp(e.endsAt)}`, details: e.agenda ?? "", location: e.location ?? "" });
  if (guests.length) q.set("add", guests.join(","));
  return `https://calendar.google.com/calendar/render?${q}`;
}

const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;").slice(0, 800);

export function toIcs(events: { id: string; title: string; startsAt: Date; endsAt: Date; location: string | null; meetUrl: string | null; updated: Date }[], allDay: { id: string; title: string; date: Date }[] = []) {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Social101//ERP//EN",
    "X-WR-CALNAME:Social101",
    ...events.flatMap((e) => [
      "BEGIN:VEVENT",
      `UID:${e.id}@social101`,
      `DTSTAMP:${stamp(e.updated)}`,
      `DTSTART:${stamp(e.startsAt)}`,
      `DTEND:${stamp(e.endsAt)}`,
      `SUMMARY:${icsText(e.title)}`,
      ...(e.location || e.meetUrl ? [`LOCATION:${icsText([e.location, e.meetUrl].filter(Boolean).join(" "))}`] : []),
      "END:VEVENT",
    ]),
    ...allDay.flatMap((d) => [
      "BEGIN:VEVENT",
      `UID:${d.id}@social101`,
      `DTSTAMP:${stamp(d.date)}`,
      `DTSTART;VALUE=DATE:${d.date.toISOString().slice(0, 10).replaceAll("-", "")}`,
      `SUMMARY:${icsText(d.title)}`,
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ].join("\r\n");
}
