// The measures used on the ads and Instagram screens, and in saved reports. Plain data and sums.

export const AD_KEYS = ["spend", "impressions", "clicks", "linkClicks", "leads", "conversations", "purchases", "purchaseValue"] as const;
export type AdTotals = Record<(typeof AD_KEYS)[number], number>;

export const noAds = (): AdTotals => ({ spend: 0, impressions: 0, clicks: 0, linkClicks: 0, leads: 0, conversations: 0, purchases: 0, purchaseValue: 0 });

export function addAds(into: AdTotals, row: Partial<AdTotals>) {
  for (const key of AD_KEYS) into[key] += row[key] ?? 0;
  return into;
}

export const sumAds = (rows: Partial<AdTotals>[]) => rows.reduce<AdTotals>((t, r) => addAds(t, r), noAds());

const per = (top: number, bottom: number, times = 1) => (bottom > 0 ? (top / bottom) * times : null);

export const rates = (t: AdTotals) => ({
  ctr: per(t.linkClicks, t.impressions, 100),
  cpc: per(t.spend, t.linkClicks),
  cpm: per(t.spend, t.impressions, 1000),
  costPerLead: per(t.spend, t.leads),
  costPerConversation: per(t.spend, t.conversations),
  costPerPurchase: per(t.spend, t.purchases),
  roas: per(t.purchaseValue, t.spend),
});

type Action = { action_type?: string; value?: string };

/** The first of these action types Meta reported. They overlap, so only one is ever counted. */
const pick = (list: Action[] | undefined, ...types: string[]) => {
  for (const type of types) {
    const found = list?.find((a) => a.action_type === type);
    if (found) return Number(found.value) || 0;
  }
  return 0;
};

export function adTotalsFrom(row: Record<string, unknown>): AdTotals {
  const n = (key: string) => Number(row[key]) || 0;
  const actions = row.actions as Action[] | undefined;
  return {
    spend: n("spend"),
    impressions: Math.round(n("impressions")),
    clicks: Math.round(n("clicks")),
    linkClicks: Math.round(n("inline_link_clicks")),
    leads: Math.round(pick(actions, "lead", "onsite_conversion.lead_grouped")),
    conversations: Math.round(pick(actions, "onsite_conversion.messaging_conversation_started_7d")),
    purchases: Math.round(pick(actions, "omni_purchase", "purchase")),
    purchaseValue: pick(row.action_values as Action[] | undefined, "omni_purchase", "purchase"),
  };
}

export const IG_METRICS = [
  ["views", "Views"],
  ["reach", "Accounts reached"],
  ["accounts_engaged", "Accounts engaged"],
  ["total_interactions", "Interactions"],
  ["likes", "Likes"],
  ["comments", "Comments"],
  ["shares", "Shares"],
  ["saves", "Saves"],
  ["profile_links_taps", "Profile button taps"],
] as const;
export type IgMetric = (typeof IG_METRICS)[number][0];
export type IgTotals = Partial<Record<IgMetric, number>>;

export type IgSaved = { from: string; to: string; now: IgTotals; before: IgTotals };

export function money(value: number | null, currency: string, exact = false) {
  if (value === null) return "—";
  const places = (exact || value < 100) && !Number.isInteger(value) ? 2 : 0;
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: places, minimumFractionDigits: places }).format(value);
}

export const count = (value: number | null | undefined) => (value === null || value === undefined ? "—" : value.toLocaleString("en-IN"));
export const percent = (value: number | null) => (value === null ? "—" : `${value.toFixed(2)}%`);

/** Change against the period before, as a whole percentage. Null when there's nothing to compare with. */
export const change = (now: number | null | undefined, before: number | null | undefined) =>
  now === null || now === undefined || !before ? null : Math.round(((now - before) / before) * 100);
