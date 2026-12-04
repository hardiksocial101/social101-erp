// What a report made from Meta numbers holds. The figures are saved with the report, so the client
// sees what was reviewed even if Meta revises them later. Plain data, safe for any screen.

import type { AdTotals, IgTotals } from "@/lib/meta/numbers";

export type AdsSnapshot = {
  kind: "ADS";
  from: string;
  to: string;
  accounts: {
    name: string;
    currency: string;
    totals: AdTotals;
    before: AdTotals;
    reach: number | null;
    daily: { date: string; spend: number }[];
    campaigns: { name: string; totals: AdTotals }[];
  }[];
};

export type SocialSnapshot = {
  kind: "SOCIAL";
  from: string;
  to: string;
  accounts: {
    username: string;
    followers: number | null;
    followerChange: number | null;
    totals: IgTotals;
    before: IgTotals;
    uniqueDays: number;
    days: number;
    reach: { date: string; value: number }[];
    posts: { type: string; caption: string; permalink: string | null; postedAt: string; views: number | null; reach: number | null; likes: number; comments: number; saves: number | null; shares: number | null }[];
    postCount: number;
  }[];
};

export type Snapshot = AdsSnapshot | SocialSnapshot;

export function readSnapshot(data: string | null): Snapshot | null {
  if (!data) return null;
  try {
    const value = JSON.parse(data) as Snapshot;
    return (value.kind === "ADS" || value.kind === "SOCIAL") && Array.isArray(value.accounts) ? value : null;
  } catch {
    return null;
  }
}
