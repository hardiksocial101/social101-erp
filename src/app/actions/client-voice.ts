"use server";

// What a client can tell us: weekly ratings, complaints and requests. Authorised either by a private
// review link (token) or by a signed-in portal account (token = null).
import { revalidatePath } from "next/cache";
import { allowAttempt, clientIp } from "@/lib/login-throttle";
import { contentSignOffIds, notify } from "@/lib/notify";
import { currentClientUser } from "@/lib/portal-session";
import { prisma } from "@/lib/prisma";
import { RATING_FIELDS } from "@/lib/ratings";
import { periodFor } from "@/lib/report-periods";
import { activeReviewLink } from "@/lib/review-link";
import { dateOnly } from "@/lib/date";
import { CLIENT_CATEGORIES, ticketHandlers } from "@/lib/tickets";
import { ClientNameSchema, NoteSchema } from "@/lib/validations/content";

export type VoiceState = { error?: string; ok?: boolean; message?: string } | undefined;

async function who(token: string | null, formData: FormData) {
  const ip = (await clientIp()).slice(0, 45);
  if (!(await allowAttempt([{ key: `voice:${ip}`, limit: 40 }]))) return { error: "Too many submissions. Please try again later." } as const;
  if (token) {
    const link = await activeReviewLink(token);
    if (!link) return { error: "This link is no longer active." } as const;
    const name = ClientNameSchema.safeParse(formData.get("name") ?? "");
    if (!name.success) return { error: name.error.issues[0]?.message ?? "Enter your name." } as const;
    return { clientId: link.clientId, name: name.data } as const;
  }
  const user = await currentClientUser();
  if (!user || user.mustChangePassword) return { error: "Please sign in again." } as const;
  return { clientId: user.clientId, name: user.name } as const;
}

export async function submitRating(token: string | null, _s: VoiceState, formData: FormData): Promise<VoiceState> {
  const from = await who(token, formData);
  if ("error" in from) return { error: from.error };
  const score = (key: string) => {
    const n = Number(formData.get(key));
    return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
  };
  const overall = score("overall");
  if (!overall) return { error: "Rate the overall performance." };
  const comment = NoteSchema.safeParse(formData.get("comment") ?? "");
  if (!comment.success) return { error: comment.error.issues[0]?.message };

  // The rating is for the week just gone; sending it again corrects it.
  const weekStart = new Date(periodFor("WEEKLY", dateOnly()).getTime() - 7 * 86_400_000);
  const data = {
    overall,
    comment: comment.data || null,
    byName: from.name,
    ...Object.fromEntries(RATING_FIELDS.map((f) => [f.key, score(f.key)])),
  };
  const key = { clientId: from.clientId, weekStart };
  await prisma.clientRating.upsert({ where: { clientId_weekStart: key }, update: data, create: { ...key, ...data } });

  const client = await prisma.client.findUniqueOrThrow({ where: { id: from.clientId } });
  await notify(await contentSignOffIds(client), { type: "CLIENT_RATING", title: `${client.name} rated last week ${overall}/5`, body: comment.data || from.name, link: `/clients/${client.id}/kpis` });
  revalidatePath(`/clients/${client.id}/kpis`);
  return { ok: true, message: "Thank you. Your rating has been recorded." };
}

export async function submitClientTicket(token: string | null, _s: VoiceState, formData: FormData): Promise<VoiceState> {
  const from = await who(token, formData);
  if ("error" in from) return { error: from.error };
  const audience = String(formData.get("audience"));
  const category = String(formData.get("category"));
  if (!["STRATEGIST", "TEAM_LEADER", "CEO"].includes(audience) || !(CLIENT_CATEGORIES as readonly string[]).includes(category)) return { error: "Choose who it's for and what it's about." };
  const subject = String(formData.get("subject") ?? "").trim().slice(0, 150);
  const body = String(formData.get("body") ?? "").trim().slice(0, 5000);
  if (!subject || !body) return { error: "Add a subject and some detail." };

  const ticket = await prisma.ticket.create({ data: { subject, body, audience, category, clientId: from.clientId, clientName: from.name } });
  const client = await prisma.client.findUniqueOrThrow({ where: { id: from.clientId } });
  await notify(await ticketHandlers(audience, client.id, category), { type: "CLIENT_TICKET", title: `${category === "COMPLAINT" ? "Complaint" : "Message"} from ${client.name}: ${subject}`, body: from.name, link: `/support/${ticket.id}` });
  revalidatePath("/support");
  revalidatePath("/portal");
  return { ok: true, message: "Sent. We'll get back to you." };
}

/** A signed-in client adds to their own ticket. */
export async function replyAsClient(ticketId: string, _s: VoiceState, formData: FormData): Promise<VoiceState> {
  const user = await currentClientUser();
  if (!user || user.mustChangePassword) return { error: "Please sign in again." };
  if (!(await allowAttempt([{ key: `voice-reply:${user.id}`, limit: 40 }]))) return { error: "Too many messages. Please try again later." };
  const ticket = await prisma.ticket.findFirst({ where: { id: ticketId, clientId: user.clientId } });
  const body = String(formData.get("body") ?? "").trim().slice(0, 5000);
  if (!ticket || !body) return { error: "Write your message." };
  await prisma.ticketMessage.create({ data: { ticketId, clientName: user.name, body } });
  await prisma.ticket.update({ where: { id: ticketId }, data: { status: ticket.status === "RESOLVED" ? "OPEN" : ticket.status, updatedAt: new Date() } });
  await notify([ticket.assigneeId, ...(await ticketHandlers(ticket.audience, ticket.clientId, ticket.category))], { type: "CLIENT_TICKET", title: `Client replied: ${ticket.subject}`, body, link: `/support/${ticketId}` });
  revalidatePath(`/portal/support/${ticketId}`);
  return { ok: true, message: "Sent." };
}
