import "server-only";

import { dateOnly } from "@/lib/date";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

const DAY = 86_400_000;

/** Where a birthday falls in a given year. 29 February is kept on the 28th in other years. */
export function birthdayIn(born: Date, year: number) {
  const date = new Date(Date.UTC(year, born.getUTCMonth(), born.getUTCDate()));
  return date.getUTCMonth() === born.getUTCMonth() ? date : new Date(Date.UTC(year, 1, 28));
}

/** Colleagues' birthdays within a range. Only the day and month are ever handed on, never the year. */
export async function birthdaysBetween(from: Date, to: Date) {
  const people = await prisma.employee.findMany({
    where: { status: { not: "EXITED" }, dateOfBirth: { not: null } },
    select: { id: true, firstName: true, lastName: true, dateOfBirth: true },
  });
  const found: { id: string; firstName: string; lastName: string; date: Date }[] = [];
  for (const { dateOfBirth, ...person } of people) {
    for (let year = from.getUTCFullYear(); year <= to.getUTCFullYear(); year++) {
      const date = birthdayIn(dateOfBirth!, year);
      if (date >= from && date <= to) found.push({ ...person, date });
    }
  }
  return found.sort((a, b) => a.date.getTime() - b.date.getTime() || a.firstName.localeCompare(b.firstName));
}

export const upcomingBirthdays = (days: number) => birthdaysBetween(dateOnly(), new Date(dateOnly().getTime() + days * DAY));

/**
 * Posts a wish in #general for anyone whose birthday is today. There is no scheduler, so it goes out
 * with the first activity of the day, and only once.
 */
export async function sendBirthdayWishes() {
  if (!(await getSettings()).birthdayWishes) return;
  const today = dateOnly();
  const claim = await prisma.companySettings.updateMany({
    where: { id: "singleton", OR: [{ lastBirthdaySweep: null }, { lastBirthdaySweep: { lt: today } }] },
    data: { lastBirthdaySweep: today },
  });
  if (!claim.count) return;
  const people = await birthdaysBetween(today, today);
  if (!people.length) return;
  const general = await prisma.channel.upsert({
    where: { uniqueKey: "name:general" },
    update: {},
    create: { kind: "PUBLIC", name: "general", topic: "Everyone at Social101", uniqueKey: "name:general" },
  });
  for (const person of people) {
    const message = await prisma.chatMessage.create({
      data: {
        channelId: general.id,
        // The birthday person is recorded against it, so replies reach them; it shows as from Social101.
        authorId: person.id,
        system: true,
        body: `🎂 Happy birthday, @${person.firstName} ${person.lastName}! Wishing you a wonderful year ahead from everyone at Social101. 🎉`,
      },
    });
    await prisma.channel.update({ where: { id: general.id }, data: { lastMessageAt: message.createdAt } });
    await notify([person.id], { type: "BIRTHDAY", title: `Happy birthday, ${person.firstName}! 🎂`, body: "From everyone at Social101.", link: `/chat/${general.id}` });
  }
}
