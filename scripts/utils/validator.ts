export type CurrencyCode = 'USD' | 'CNY' | 'EUR' | 'GBP' | 'JPY' | 'KRW' | 'SGD';

export interface ScrapedPrice {
  /** Only official DeepSeek or a confirmed StreamLake DeepSeek route. */
  deepseekWindow?: boolean;
  observedAt?: string;
  modelName: string;
  modelSlug: string;
  /** OpenRouter namespace resolved to a producer slug; never inferred from display copy. */
  producerSlug?: string;
  inputPricePer1M: number;
  outputPricePer1M: number;
  cachedInputPricePer1M?: number | null;
  promoEndsAt?: string | null;
  regularInputPricePer1M?: number | null;
  regularOutputPricePer1M?: number | null;
  regularCachedInputPricePer1M?: number | null;
  contextWindow?: number;
  rateLimit?: string | number;
  isAvailable: boolean;
  currency?: CurrencyCode;
  /** Source-provided release/listing timestamp, when available. */
  releasedAt?: string;
  /**
   * Source-specific provenance attached to the api_channel_prices row.
   * Scraper-owned: overwritten on every run. Scrapers that don't set it
   * leave existing notes untouched.
   */
  notes?: string;
}

export interface ScrapedPriceVariant {
  /** Only official DeepSeek or a confirmed StreamLake DeepSeek route. */
  deepseekWindow?: boolean;
  observedAt?: string;
  modelName: string;
  modelSlug: string;
  variantKey: string;
  variantName: string;
  /** tier | service_group | default_route | cheapest_endpoint | upstream_provider | region | context_band | batch | other */
  variantKind?: string;
  sourceGroupKey?: string;
  sourceGroupName?: string;
  sourcePricingVersion?: string;
  sourceUpdatedAt?: string;
  sourceUrl?: string;
  inputPricePer1M: number;
  outputPricePer1M: number;
  /** null explicitly clears a previously published cache-read price. */
  cachedInputPricePer1M?: number | null;
  cacheCreatePricePer1M?: number;
  currency?: CurrencyCode;
  priceUnit?: string;
  isAvailable: boolean;
  isPublic?: boolean;
  isSelfService?: boolean;
  isPartnerOnly?: boolean;
  isHeadline?: boolean;
  headlineRank?: number;
  headlineReason?: string;
  constraints?: Record<string, unknown>;
  raw?: Record<string, unknown>;
  notes?: string;
}

/** Native-unit rate (per image, per second, …). Not a token price. */
export interface ScrapedUsagePrice {
  modelName: string;
  modelSlug: string;
  priceKind: string;
  unit: string;
  price: number;
  currency?: CurrencyCode;
  constraints?: Record<string, unknown>;
  sourceUrl?: string;
  notes?: string;
}

export interface ScraperResult {
  source: string;
  success: boolean;
  prices: ScrapedPrice[];
  variants?: ScrapedPriceVariant[];
  /** Image/video (and other non-token) rates. Empty for token scrapers. */
  usagePrices?: ScrapedUsagePrice[];
  /** Explicitly unknown official base prices; never represent these as zero. */
  unverifiedPrices?: Array<{ modelName: string; modelSlug: string; notes: string }>;
  errors?: string[];
  /**
   * Known-model names whose header is on the page. A missed price window must
   * not soft-retire that channel as "absent from scrape".
   */
  mentionedModelSlugs?: string[];
  /** Explicit delistings or identity reassignments. Omitted rows in partial feeds are unknown. */
  unavailableModelSlugs?: string[];
  /**
   * Item-level problems (e.g. one model with a malformed price) that did not
   * invalidate the rest of the result. Logged and recorded in scrape_logs, and
   * they suppress full-catalog retirement, but do not fail the run.
   */
  warnings?: string[];
}

export function validatePrice(price: number): boolean {
  return typeof price === 'number' && price >= 0 && price < 1000;
}

export function calculateChangePercent(oldPrice: number, newPrice: number): number {
  if (oldPrice === 0) return 0;
  return ((newPrice - oldPrice) / oldPrice) * 100;
}

export function isSignificantChange(changePercent: number): boolean {
  return Math.abs(changePercent) > 20;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeModelName(name: string): string {
  // Handle OpenRouter format "OpenAI: GPT-5.1" -> extract "GPT-5.1"
  // Handle "Provider: Model Name" format
  let cleaned = name
    .replace(/\s+/g, ' ')
    .trim();

  // If contains ": ", extract the part after it
  if (cleaned.includes(': ')) {
    const parts = cleaned.split(': ');
    // If the part after colon looks like a model name (contains letters), use it
    const lastPart = parts[parts.length - 1];
    if (/[a-zA-Z]/.test(lastPart)) {
      cleaned = lastPart;
    }
  }

  return cleaned;
}
