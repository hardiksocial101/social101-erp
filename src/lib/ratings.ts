/** Which things a client is asked to rate, based on the services they take. */
export const RATING_FIELDS = [
  { key: "design", label: "Design", services: ["SOCIAL_MEDIA", "BRANDING"] },
  { key: "content", label: "Content", services: ["SOCIAL_MEDIA"] },
  { key: "video", label: "Video", services: ["SOCIAL_MEDIA", "PRODUCTION"] },
  { key: "ads", label: "Ads", services: ["ADS"] },
  { key: "seo", label: "SEO", services: ["SEO"] },
  { key: "website", label: "Website", services: ["WEBSITE"] },
] as const;

export type RatingKey = (typeof RATING_FIELDS)[number]["key"];

export function ratingFieldsFor(services: string[]) {
  const fields = RATING_FIELDS.filter((f) => f.services.some((s) => services.includes(s)));
  // With no services recorded yet, the usual creative three are asked.
  return fields.length ? fields : RATING_FIELDS.slice(0, 3);
}

export const RATING_FACES = ["😞", "🙁", "😐", "🙂", "🤩"];
