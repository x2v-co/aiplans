import { unstable_cache } from 'next/cache';
import {
  generateWhitelistPlanPairs,
  planMonthlyPriceNative,
} from './compare-plan-pairs';
import type { CurrencyCode } from './currency';
import { getPlans } from './plans';

export interface WhitelistPlanPairSummary {
  pairSlug: string;
  slugA: string;
  slugB: string;
  nameA: string;
  nameB: string;
  providerNameA: string;
  providerNameB: string;
  monthlyPriceNativeA: number | null;
  currencyA: CurrencyCode;
  monthlyPriceNativeB: number | null;
  currencyB: CurrencyCode;
  hasQuotaBench: boolean;
}

async function computeWhitelistPlanPairSummaries(): Promise<WhitelistPlanPairSummary[]> {
  // Always compute against `includeModels: true` so the cached whitelist matches
  // the authoritative sitemap & page `index, follow` set 1:1.
  const plans = await getPlans({ includeModels: true });
  return generateWhitelistPlanPairs(plans).map((pair) => ({
    pairSlug: pair.pairSlug,
    slugA: pair.slugA,
    slugB: pair.slugB,
    nameA: pair.planA.name,
    nameB: pair.planB.name,
    providerNameA: pair.planA.provider?.name ?? '',
    providerNameB: pair.planB.provider?.name ?? '',
    monthlyPriceNativeA: planMonthlyPriceNative(pair.planA),
    currencyA: ((pair.planA.currency || 'USD').toUpperCase() as CurrencyCode),
    monthlyPriceNativeB: planMonthlyPriceNative(pair.planB),
    currencyB: ((pair.planB.currency || 'USD').toUpperCase() as CurrencyCode),
    hasQuotaBench: pair.hasQuotaBench,
  }));
}

const loadCachedWhitelistPlanPairs = unstable_cache(
  computeWhitelistPlanPairSummaries,
  ['whitelist-plan-compare-pairs-v1'],
  { revalidate: 300 },
);

/**
 * Return up to `limit` authoritative whitelisted subscription A vs B pair cards,
 * backed by a 300s cross-request cache so `/plans`, `/compare/plans`, and
 * `/quota-bench` share one DB lookup and never emit links to non-indexable pairs.
 */
export async function getCachedWhitelistPlanPairs(
  limit = 9,
): Promise<WhitelistPlanPairSummary[]> {
  if (!process.env.DATABASE_URL) return [];
  let pairs: WhitelistPlanPairSummary[];
  try {
    pairs = await loadCachedWhitelistPlanPairs();
  } catch {
    // Gracefully fall back outside Next.js incremental cache (e.g. scripts/tests).
    pairs = await computeWhitelistPlanPairSummaries().catch(() => []);
  }
  return pairs.slice(0, Math.max(1, limit));
}
