import "server-only";

import { z } from "zod";
import { Service } from "@/lib/agency";
import { leadPeople, takeEnquiry } from "@/lib/leads";
import { allowAttempt, clientIp } from "@/lib/login-throttle";
import { warnOnce } from "@/lib/warn";

const text = (max: number) => z.string().trim().max(max).optional().default("");

const Form = z
  .object({
    name: z.string().trim().min(2, "Enter your name.").max(150),
    phone: text(40),
    email: z.union([z.literal(""), z.string().trim().email("Enter a valid email.").max(150)]).optional().default(""),
    company: text(150),
    city: text(100),
    budget: text(100),
    message: text(5000),
    utm_source: text(100),
    utm_medium: text(100),
    utm_campaign: text(150),
    gclid: text(500),
    fbclid: text(500),
    page_url: text(1000),
  })
  .refine((v) => v.phone || v.email, "Leave a phone number or an email so we can reach you.");

const KEYS = ["name", "phone", "email", "company", "city", "budget", "message", "utm_source", "utm_medium", "utm_campaign", "gclid", "fbclid", "page_url"] as const;

/** One path for enquiries from our hosted form and from the company website. */
export async function websiteEnquiry(get: (key: string) => unknown, services: string[], channel: "form" | "api") {
  // A field people never see; only form-filling bots complete it.
  if (String(get("company_website") ?? "")) return { ok: true } as const;
  const ip = (await clientIp()).slice(0, 45);
  // Our own form and the website's forwarding have separate allowances, so flooding one can't block
  // the other. The website forwards everything from one server address, so that one is generous.
  const limits = channel === "form" ? { each: 10, all: 150 } : { each: 120, all: 600 };
  if (!(await allowAttempt([{ key: `lead-${channel}:${ip}`, limit: limits.each }, { key: `lead-${channel}:all`, limit: limits.all }]))) {
    await warnOnce(`lead-${channel}`, await leadPeople().then((p) => p.map((x) => x.id)), "Enquiries are being turned away: too many in a short time", "/crm");
    return { error: "Too many enquiries from here. Please try again later." } as const;
  }
  const v = Form.safeParse(Object.fromEntries(KEYS.map((k) => [k, String(get(k) ?? "")])));
  if (!v.success) return { error: v.error.issues[0]?.message ?? "Check the form." } as const;
  const d = v.data;
  const wanted = services.filter((s) => (Service as readonly string[]).includes(s));
  // A click from an ad is credited to the ad, even though it arrived through the website.
  const source = d.gclid ? "GOOGLE_AD" : d.fbclid && /paid|cpc|ad/i.test(d.utm_medium) ? "META_AD" : "WEBSITE";
  await takeEnquiry({
    name: d.name, phone: d.phone, email: d.email, company: d.company, city: d.city, budget: d.budget, message: d.message,
    services: wanted.length ? `,${wanted.join(",")},` : null,
    source, utmSource: d.utm_source, utmMedium: d.utm_medium, utmCampaign: d.utm_campaign, clickId: d.gclid || d.fbclid, pageUrl: d.page_url,
  });
  return { ok: true } as const;
}
