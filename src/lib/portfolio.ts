import { sumMinor } from "./money";
import type { FindingTotals } from "./review";

export type PortfolioItem = { currency: string; isDemo: boolean; stale: boolean; lastRunAt: string | null; totals: FindingTotals };
export type CurrencyTotals = { currency: string; potentialMinor: number; confirmedMinor: number; resolvedMinor: number; assessments: number };

/** Only real assessments whose reconciliation matches their current records count towards a business total. */
export const countsTowardsTotals = (p: PortfolioItem) => !p.isDemo && !p.stale && p.lastRunAt !== null;

/** Business totals, one per currency. Currencies are never added together. */
export function portfolioTotals(items: readonly PortfolioItem[]): CurrencyTotals[] {
  return [...Map.groupBy(items.filter(countsTowardsTotals), (p) => p.currency)].sort(([a], [b]) => a.localeCompare(b)).map(([currency, group]) => ({
    currency, assessments: group.length,
    potentialMinor: sumMinor(group.map((p) => p.totals.potentialMinor)),
    confirmedMinor: sumMinor(group.map((p) => p.totals.confirmedMinor)),
    resolvedMinor: sumMinor(group.map((p) => p.totals.resolvedMinor)),
  }));
}
