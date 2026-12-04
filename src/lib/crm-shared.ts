// Labels and small rules for the sales pipeline. Safe to use anywhere.
export const STAGES = ["NEW", "CONTACTED", "MEETING", "PROPOSAL", "NEGOTIATION", "WON", "LOST"] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABEL: Record<string, string> = { NEW: "New", CONTACTED: "Contacted", MEETING: "Meeting", PROPOSAL: "Proposal sent", NEGOTIATION: "Negotiating", WON: "Won", LOST: "Lost" };
export const OPEN_STAGES: string[] = ["NEW", "CONTACTED", "MEETING", "PROPOSAL", "NEGOTIATION"];

export const SOURCES = ["WEBSITE", "META_AD", "GOOGLE_AD", "INSTAGRAM", "WHATSAPP", "REFERRAL", "WALK_IN", "OUTREACH", "IMPORT", "OTHER"] as const;
export const SOURCE_LABEL: Record<string, string> = { WEBSITE: "Website", META_AD: "Meta ads", GOOGLE_AD: "Google ads", INSTAGRAM: "Instagram", WHATSAPP: "WhatsApp", REFERRAL: "Referral", WALK_IN: "Walk-in", OUTREACH: "Outreach", IMPORT: "Imported list", OTHER: "Other" };

export const ACTIVITY_LABEL: Record<string, string> = { NOTE: "Note", CALL: "Call", WHATSAPP: "WhatsApp", EMAIL: "Email", MEETING: "Meeting", STAGE: "Stage", ENQUIRY: "Enquiry" };
/** Logging one of these counts as having been in touch. */
export const CONTACT_KINDS = ["CALL", "WHATSAPP", "EMAIL", "MEETING"];

export function phoneKey(phone: string | null | undefined) {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length >= 7 ? digits.slice(-10) : null;
}

/** A WhatsApp chat address; ten-digit numbers are taken to be Indian. */
export function whatsappLink(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}`;
}
