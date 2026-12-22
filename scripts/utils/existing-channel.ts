import { canonicalizeModelSlug } from './model-normalizer';
import type { ScraperResult } from './validator';

export type ChannelRow = {
  provider_id: number;
  model_id: number;
  slug: string;
  currency: string;
  variant_key: string | null;
};

// createProducts:false alone still lets a gateway add a price for any known model.
// Refreshers only see already active pairs and their published variant keys.
export function existingChannel(result: ScraperResult, rows: ChannelRow[]) {
  const products = new Map(rows.map(row => [row.slug, row]));
  const keys = new Set(rows.map(row => JSON.stringify([row.slug, row.variant_key])));
  const prices = result.prices.filter(price => {
    const row = products.get(canonicalizeModelSlug(price.modelSlug));
    return row && row.currency === price.currency;
  });
  const active = new Set(prices.map(price => canonicalizeModelSlug(price.modelSlug)));
  const variants = result.variants?.filter(v => {
    const slug = canonicalizeModelSlug(v.modelSlug);
    return active.has(slug) && keys.has(JSON.stringify([slug, v.variantKey]))
      && products.get(slug)?.currency === v.currency;
  });
  return { products, prices, variants };
}
