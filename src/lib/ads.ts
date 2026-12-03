type Campaign = { startDate: Date; endDate: Date; budget: number; status: string; results: { spend: number; impressions: number; clicks: number; leads: number }[] };

/** Totals, unit costs, and whether spend is keeping pace with the time elapsed. */
export function campaignStats(c: Campaign, today: Date) {
  const sum = (key: "spend" | "impressions" | "clicks" | "leads") => c.results.reduce((t, r) => t + r[key], 0);
  const spend = sum("spend");
  const impressions = sum("impressions");
  const clicks = sum("clicks");
  const leads = sum("leads");
  const days = Math.round((c.endDate.getTime() - c.startDate.getTime()) / 86_400_000) + 1;
  const elapsed = Math.min(Math.max(Math.round((today.getTime() - c.startDate.getTime()) / 86_400_000), 0), days);
  const expected = (c.budget * elapsed) / days;
  // Flagged when spend is more than 15% away from an even daily pace.
  const pace = c.status !== "LIVE" || expected <= 0 ? null : spend > expected * 1.15 ? "Overspending" : spend < expected * 0.85 ? "Underspending" : "On pace";
  return {
    spend,
    impressions,
    clicks,
    leads,
    ctr: impressions ? (clicks / impressions) * 100 : null,
    cpc: clicks ? spend / clicks : null,
    cpl: leads ? spend / leads : null,
    pace: spend > c.budget ? "Over budget" : pace,
  };
}
