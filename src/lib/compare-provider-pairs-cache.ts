import { unstable_cache } from 'next/cache';
import { generateWhitelistProviderPairs } from './compare-provider-pairs';
import { getGroupedProducts } from './grouped-products';
import { providerDisplayName } from './provider-display-name';

export interface WhitelistProviderPairSummary {
  pairSlug: string;
  slugA: string;
  slugB: string;
  nameAEn: string;
  nameAZh: string;
  nameBEn: string;
  nameBZh: string;
  modelCountA: number;
  modelCountB: number;
  overlapCount: number;
  supportsCnyA: boolean;
  supportsCnyB: boolean;
}

async function computeWhitelistProviderPairSummaries(): Promise<WhitelistProviderPairSummary[]> {
  const products = await getGroupedProducts('llm');
  return generateWhitelistProviderPairs(products).map((pair) => ({
    pairSlug: pair.pairSlug,
    slugA: pair.slugA,
    slugB: pair.slugB,
    nameAEn: providerDisplayName(pair.providerA.provider, 'en') || pair.providerA.provider.name || pair.slugA,
    nameAZh: providerDisplayName(pair.providerA.provider, 'zh') || pair.providerA.provider.name || pair.slugA,
    nameBEn: providerDisplayName(pair.providerB.provider, 'en') || pair.providerB.provider.name || pair.slugB,
    nameBZh: providerDisplayName(pair.providerB.provider, 'zh') || pair.providerB.provider.name || pair.slugB,
    modelCountA: pair.providerA.standardModelCount,
    modelCountB: pair.providerB.standardModelCount,
    overlapCount: pair.overlapCount,
    supportsCnyA: pair.providerA.supportsCnyBilling,
    supportsCnyB: pair.providerB.supportsCnyBilling,
  }));
}

const loadCachedWhitelistProviderPairs = unstable_cache(
  computeWhitelistProviderPairSummaries,
  ['whitelist-provider-compare-pairs-v1'],
  { revalidate: 300 },
);

async function loadAllAuthoritativeProviderPairs(): Promise<WhitelistProviderPairSummary[]> {
  if (!process.env.DATABASE_URL) return [];
  try {
    return await loadCachedWhitelistProviderPairs();
  } catch {
    // Gracefully fall back outside Next.js incremental cache (e.g. scripts/tests).
    return computeWhitelistProviderPairSummaries().catch(() => []);
  }
}

/**
 * Return up to `limit` authoritative whitelisted provider A vs B pair cards,
 * backed by a 300s cross-request cache so `/api-pricing` and `/providers/[slug]`
 * share one DB lookup and never emit internal links to non-indexable pairs.
 */
export async function getCachedWhitelistProviderPairs(
  limit = 9,
): Promise<WhitelistProviderPairSummary[]> {
  const pairs = await loadAllAuthoritativeProviderPairs();
  return pairs.slice(0, Math.max(1, limit));
}

/**
 * Return authoritative whitelisted provider comparison links involving `providerSlug`.
 */
export async function getCachedWhitelistProviderPairsForProvider(
  providerSlug: string,
  limit = 6,
): Promise<WhitelistProviderPairSummary[]> {
  const normalized = providerSlug.trim();
  if (!normalized) return [];
  const pairs = await loadAllAuthoritativeProviderPairs();
  return pairs
    .filter((pair) => pair.slugA === normalized || pair.slugB === normalized)
    .slice(0, Math.max(1, limit));
}
