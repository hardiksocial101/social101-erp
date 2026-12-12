import "server-only";

import { dateOnly } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import type { Role } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { dutyElsewhere, SHOOT_NOTE } from "@/lib/wfh";
import { istMoment, shiftFor } from "@/lib/work-hours";

// The in-time is set once a day and never moves. It is never earlier than the earliest in-time
// (9:30 am as standard): someone who arrives earlier counts from then.
//
// With location check-in on, people check in by sharing their location, and the app waits until
// they do; signing in or using the app doesn't set it. With it off, the first sign-in or use of
// the app on a working day sets it, but not before the earliest in-time, so opening the app at
// home in the morning doesn't count as arriving.
//
// Location isn't asked for on a day someone is known to be elsewhere: an approved work-from-home
// day, or crew on a scheduled shoot. Those days work as if location check-in were off.

export type Place = { lat: number; lng: number; accuracy: number; distance: number | null; away: string | null };

type Options = { at?: Date; auto?: boolean; place?: Place };

export async function recordInTime(employeeId: string, { at = new Date(), auto = false, place }: Options = {}) {
  const date = dateOnly(at);
  const key = { employeeId_date: { employeeId, date } };
  const existing = await prisma.attendanceRecord.findUnique({ where: key, select: { checkIn: true, notes: true } });
  if (existing?.checkIn) return existing.checkIn;

  const settings = await getSettings();
  const earliest = istMoment(date, settings.earliestInTime);
  const duty = await dutyElsewhere(employeeId, date);
  if (auto && ((settings.locationCheckIn && !duty) || at < earliest || !(await isWorkingDay(employeeId, date)))) return null;

  const checkIn = at < earliest ? earliest : at;
  const where = place
    ? { checkInLat: place.lat, checkInLng: place.lng, checkInAccuracy: place.accuracy, checkInDistance: place.distance, checkInAway: place.away }
    : {};
  const status = duty?.kind === "WFH" ? "WFH" : "PRESENT";
  const notes = duty?.kind === "SHOOT" ? [existing?.notes, duty.label].filter(Boolean).join(" · ").slice(0, 500) : existing?.notes;
  const saved = await prisma.attendanceRecord.upsert({
    where: key,
    update: { checkIn, lastActiveAt: at, status, ...(notes ? { notes } : {}), ...where },
    create: { employeeId, date, checkIn, lastActiveAt: at, status, ...(notes ? { notes } : {}), ...where },
  });
  return saved.checkIn;
}

async function isWorkingDay(employeeId: string, date: Date) {
  if (!shiftFor(date, await getSettings())) return false;
  const [holiday, leave] = await Promise.all([
    prisma.holiday.findFirst({ where: { date, isOptional: false }, select: { id: true } }),
    prisma.leaveRequest.findFirst({ where: { employeeId, status: "APPROVED", startDate: { lte: date }, endDate: { gte: date } }, select: { id: true } }),
  ]);
  return !holiday && !leave;
}

/** Whether location check-in is on and set up (an office location has been saved). */
export async function locationCheckInOn() {
  const s = await getSettings();
  return s.locationCheckIn && s.officeLat !== null && s.officeLng !== null;
}

/** True when this person must check in with their location before using the app today. */
export async function mustCheckIn(session: { employeeId: string; role: Role }) {
  if (session.role === "ADMIN" || !(await locationCheckInOn())) return false;
  const date = dateOnly();
  const record = await prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: session.employeeId, date } }, select: { checkIn: true } });
  return !record?.checkIn && (await isWorkingDay(session.employeeId, date)) && !(await dutyElsewhere(session.employeeId, date));
}

/** Whether checking in today shares this person's location: it's on, and they aren't known to be elsewhere. */
export async function locationNeededToday(employeeId: string) {
  return (await locationCheckInOn()) && !(await dutyElsewhere(employeeId, dateOnly()));
}

/** Metres between two points on the earth. */
export function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * 6_371_000 * Math.asin(Math.sqrt(h)));
}

type Where = { checkInLat: number | null; checkInLng: number | null; checkInDistance: number | null; checkInAway: string | null; status?: string; notes?: string | null };

/** "At the office", or where they said they were when not, for showing beside an in-time. */
export function placeLabel(r: Where | null | undefined) {
  if (!r) return null;
  if (r.status === "WFH") return "Working from home";
  const shoot = r.notes?.split(" · ").find((part) => part.startsWith(SHOOT_NOTE));
  if (shoot) return shoot;
  if (r.checkInLat === null) return null;
  if (!r.checkInAway) return "Checked in at the office";
  const far = r.checkInDistance === null ? "" : ` (${r.checkInDistance >= 1000 ? `${(r.checkInDistance / 1000).toFixed(1)} km` : `${r.checkInDistance} m`} away)`;
  return `Away from the office${far}: ${r.checkInAway}`;
}

/** A map of where someone checked in, for HR and admins. */
export function placeMapUrl(r: Where) {
  return r.checkInLat === null || r.checkInLng === null ? null : `https://www.google.com/maps?q=${r.checkInLat.toFixed(6)},${r.checkInLng.toFixed(6)}`;
}
