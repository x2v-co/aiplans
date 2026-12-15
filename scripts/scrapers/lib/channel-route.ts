import type { ChannelRoute } from '../../../src/lib/channel-routes';
import { validatePrice, type ScrapedPrice, type ScrapedPriceVariant, type ScraperResult } from '../../utils/validator';

export interface RouteQuote {
  id: string;
  standardId: string;
  /** USD per million tokens, after applying the public route price. */
  input: number;
  output: number;
  cache: number | null;
  contextWindow?: number;
}

/** Vendor adapters supply quotes. Never create products or mix a parent rate
 * into a route. Verify the pair of IDs before any rows reach the writer. */
export function routeResult(route: ChannelRoute, quotes: RouteQuote[]): ScraperResult {
  const prices: ScrapedPrice[] = [];
  const variants: ScrapedPriceVariant[] = [];
  const seen = new Set<string>();
  for (const q of quotes) {
    const match = Object.entries(route.models).find(([, model]) => model.id === q.id);
    if (!match || match[1].standardId !== q.standardId || seen.has(match[0])) {
      throw new Error('Unknown, mismatched or duplicate route: ' + q.id);
    }
    const [slug] = match;
    seen.add(slug);
    if (!validatePrice(q.input) || q.input === 0 || !validatePrice(q.output) || q.output < q.input ||
        (q.cache !== null && (!validatePrice(q.cache) || q.cache > q.input))) {
      throw new Error('Invalid route prices: ' + q.id);
    }
    const sourceUrl = route.modelUrl + q.id;
    const price: ScrapedPrice = {
      modelName: slug, modelSlug: slug, currency: 'USD', isAvailable: true,
      inputPricePer1M: q.input, outputPricePer1M: q.output, cachedInputPricePer1M: q.cache,
      contextWindow: q.contextWindow, notes: route.name + ': ' + sourceUrl,
    };
    prices.push(price);
    variants.push({
      ...price, variantKey: 'default', variantName: q.id, variantKind: 'default_route',
      sourceUrl, priceUnit: 'per_1m_tokens', isHeadline: true, headlineRank: 0,
      isPublic: true, isSelfService: true, isPartnerOnly: false,
      headlineReason: route.name + ' published rate for ' + q.id,
      constraints: { vendor_id: q.id, standard_id: q.standardId },
    });
  }
  if (!prices.length) throw new Error('No verified prices for ' + route.name);
  return { source: route.name, success: true, prices, variants };
}
