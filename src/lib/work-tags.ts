export const TaskNature = ["STRATEGY", "CONTENT", "DESIGN", "VIDEO", "SHOOT", "ADS", "SEO", "WEBSITE", "CLIENT_MEETING", "ADMIN"] as const;

/** Stored as ",one,two," so a tag can be matched exactly with a simple "contains". */
export function normalizeTags(input: string) {
  const tags = [...new Set(input.split(/[,#]/).map((t) => t.trim().toLowerCase().replace(/\s+/g, "-").slice(0, 30)).filter(Boolean))].slice(0, 10);
  return tags.length ? `,${tags.join(",")},` : null;
}

export const tagList = (stored: string | null) => stored?.split(",").filter(Boolean) ?? [];
