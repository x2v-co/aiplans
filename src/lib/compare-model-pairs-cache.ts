import { unstable_cache } from 'next/cache';
import { generateWhitelistModelPairs } from './compare-model-pairs';
import { getGroupedProducts } from './grouped-products';
import { formatModelName } from './model-names';

export interface WhitelistPairLink {
  pairSlug: string;
  slugA: string;
  slugB: string;
  nameA: string;
  nameB: string;
}

async function computeWhitelistPairLinks(): Promise<WhitelistPairLink[]> {
  const products = await getGroupedProducts('llm');
  return generateWhitelistModelPairs(products).map((pair) => ({
    pairSlug: pair.pairSlug,
    slugA: pair.slugA,
    slugB: pair.slugB,
    nameA: formatModelName(pair.modelA.name),
    nameB: formatModelName(pair.modelB.name),
  }));
}

const loadCachedWhitelistPairLinks = unstable_cache(
  computeWhitelistPairLinks,
  ['whitelist-model-compare-pairs-v1'],
  { revalidate: 300 },
);

/**
 * Return only whitelisted canonical A vs B comparison links involving `modelSlug`,
 * backed by a 300s cross-request cache so individual `/models/[slug]` pages do
 * not recompute the full LLM catalog on every render.
 */
export async function getWhitelistPairLinksForModel(
  modelSlug: string,
  limit = 6,
): Promise<WhitelistPairLink[]> {
  let pairs: WhitelistPairLink[];
  try {
    pairs = await loadCachedWhitelistPairLinks();
  } catch {
    // Gracefully fall back outside Next.js incremental cache (e.g. unit tests).
    pairs = await computeWhitelistPairLinks().catch(() => []);
  }
  return pairs
    .filter((pair) => pair.slugA === modelSlug || pair.slugB === modelSlug)
    .slice(0, Math.max(1, limit));
}
