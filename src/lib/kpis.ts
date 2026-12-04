// KPI arithmetic and starter sets. Pure functions, shared by pages and actions.
import { periodFor } from "@/lib/report-periods";
import { dateOnly, formatDate } from "@/lib/date";

/** Percent of target reached, capped at 150. For "lower is better", under target scores above 100. */
export function achievement(value: number, target: number, lowerIsBetter: boolean) {
  const ratio = lowerIsBetter ? (value <= 0 ? 1.5 : target / value) : target <= 0 ? 1 : value / target;
  return Math.round(Math.min(Math.max(ratio, 0), 1.5) * 100);
}

/** The current period and the ones before it, newest first. */
export function recentPeriods(cadence: string, count: number, today = dateOnly()) {
  const first = periodFor(cadence, today);
  return Array.from({ length: count }, (_, i) =>
    cadence === "WEEKLY"
      ? new Date(first.getTime() - i * 7 * 86_400_000)
      : new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() - i, 1))
  );
}

export function periodLabel(cadence: string, start: Date) {
  return cadence === "WEEKLY" ? `Week of ${formatDate(start)}` : start.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
}

type Starter = { name: string; unit?: string; cadence: "WEEKLY" | "MONTHLY"; target: number; lowerIsBetter?: boolean; jobRole: string };

/** Starting points by service. The targets are placeholders to be set per client. */
export const STARTER_KPIS: Record<string, Starter[]> = {
  SOCIAL_MEDIA: [
    { name: "New followers", cadence: "MONTHLY", target: 500, jobRole: "BRAND_STRATEGIST" },
    { name: "Engagement rate", unit: "%", cadence: "MONTHLY", target: 4, jobRole: "BRAND_STRATEGIST" },
    { name: "Reach", cadence: "WEEKLY", target: 10000, jobRole: "BRAND_STRATEGIST" },
  ],
  ADS: [
    { name: "Leads from ads", cadence: "WEEKLY", target: 25, jobRole: "SEO_ADS_MANAGER" },
    { name: "Cost per lead", unit: "₹", cadence: "WEEKLY", target: 200, lowerIsBetter: true, jobRole: "SEO_ADS_MANAGER" },
  ],
  SEO: [
    { name: "Organic visits", cadence: "MONTHLY", target: 1000, jobRole: "SEO_ADS_MANAGER" },
    { name: "Keywords on page one", cadence: "MONTHLY", target: 10, jobRole: "SEO_ADS_MANAGER" },
  ],
  WEBSITE: [
    { name: "Website enquiries", cadence: "MONTHLY", target: 30, jobRole: "WEB_DEVELOPER" },
    { name: "Page load time", unit: "sec", cadence: "MONTHLY", target: 3, lowerIsBetter: true, jobRole: "WEB_DEVELOPER" },
  ],
  PRODUCTION: [{ name: "Video watch-through", unit: "%", cadence: "MONTHLY", target: 30, jobRole: "VIDEO_EDITOR" }],
};
