// Rules for the content calendar and client approval. Shared by pages and actions.
export const PostStatus = ["DRAFT", "INTERNAL_REVIEW", "CLIENT_REVIEW", "CHANGES_REQUESTED", "APPROVED", "PUBLISHED", "REJECTED"] as const;
export type PostStatus = (typeof PostStatus)[number];

export const Platform = ["INSTAGRAM", "FACEBOOK", "LINKEDIN", "X", "YOUTUBE"] as const;
export type Platform = (typeof Platform)[number];

export const PostFormat = ["POST", "CAROUSEL", "REEL", "STORY", "VIDEO"] as const;

export const STATUS_META: Record<PostStatus, { label: string; chip: string; dot: string }> = {
  DRAFT: { label: "Draft", chip: "bg-secondary text-secondary-foreground", dot: "bg-neutral-400" },
  INTERNAL_REVIEW: { label: "Internal review", chip: "bg-[#e9ecf5] text-[#2e4272]", dot: "bg-[#2e4272]" },
  CLIENT_REVIEW: { label: "With client", chip: "bg-[#fbf0d9] text-[#8f5b00]", dot: "bg-[#d18a0b]" },
  CHANGES_REQUESTED: { label: "Changes requested", chip: "bg-[#fbe4e1] text-destructive", dot: "bg-destructive" },
  APPROVED: { label: "Approved", chip: "bg-[#e6f0e4] text-success", dot: "bg-success" },
  PUBLISHED: { label: "Published", chip: "bg-primary text-primary-foreground", dot: "bg-primary" },
  REJECTED: { label: "Rejected", chip: "bg-destructive text-white", dot: "bg-destructive" },
};

export const PLATFORM_LABEL: Record<Platform, string> = {
  INSTAGRAM: "Instagram",
  FACEBOOK: "Facebook",
  LINKEDIN: "LinkedIn",
  X: "X",
  YOUTUBE: "YouTube",
};

/** Content can only change while the team holds it. What a client is reviewing or has approved is frozen. */
export const EDITABLE_STATUSES: PostStatus[] = ["DRAFT", "INTERNAL_REVIEW", "CHANGES_REQUESTED"];

/** Statuses whose full content a client may see. */
export const CLIENT_VISIBLE_STATUSES: PostStatus[] = ["CLIENT_REVIEW", "APPROVED", "PUBLISHED"];

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const MAX_IMAGES_PER_POST = 10;

export function parsePlatforms(value: string): Platform[] {
  return value.split(",").filter((p): p is Platform => (Platform as readonly string[]).includes(p));
}

export function isReviewOverdue(post: { status: string; reviewDueAt: Date | null }, now = new Date()) {
  return post.status === "CLIENT_REVIEW" && post.reviewDueAt !== null && post.reviewDueAt < now;
}

/** "2026-12" for the month containing a date-only value. */
export function monthKey(d: Date) {
  return d.toISOString().slice(0, 7);
}

export function monthRange(key: string) {
  const [year, month] = key.split("-").map(Number);
  return { start: new Date(Date.UTC(year, month - 1, 1)), end: new Date(Date.UTC(year, month, 1)) };
}

export function shiftMonth(key: string, by: number) {
  const { start } = monthRange(key);
  return monthKey(new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + by, 1)));
}

export function isMonthKey(value: string | undefined): value is string {
  return Boolean(value && /^20\d{2}-(0[1-9]|1[0-2])$/.test(value));
}
