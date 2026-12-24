/**
 * Impact Relay scraper — https://impact-relay.com
 *
 * Public, unauthenticated catalog (verified 2026-12-08):
 *   GET https://api.impact-relay.com/v1/models
 *
 * Shape: `{ object, data:[{ id, pricing:{ input, output, cached_input, cache_write,
 * unit:"usd_per_1m_tokens" }, ... }], currency:"USD" }`.
 * Amounts are already USD per 1M tokens. `pricing_per_token` and `exchange_rate`
 * are not billing inputs — this channel is stored in USD, never FX-converted.
 *
 * A same-day check of GET https://api.impact-relay.com/v1/pricing/new-api showed
 * a single self-service group (`usable_group.default`, `group_ratio` 1). There
 * is no cheaper 福利/特价 tier to choose between, so the models-endpoint price
 * is the headline. Uncensored, abliterated, `*-free`, and the `auto` router
 * sentinel are not canonical planprice models and are skipped.
 *
 * NO FALLBACK DATA — fails loud when the payload shape changes.
 */

import type { ScrapedPrice, ScrapedPriceVariant, ScraperResult } from '../utils/validator';
import { validatePrice } from '../utils/validator';
import { runScraperCli } from './lib/cli-exit';

export const IMPACT_RELAY_MODELS_API = 'https://api.impact-relay.com/v1/models';
const IMPACT_RELAY_MODELS_PAGE = 'https://impact-relay.com/models';

/**
 * Vendor id → canonical planprice slug. Checked against the public sitemap
 * on 2026-12-08. Only token-billed LLM rows that already exist are mapped.
 * 29 ids matched; MIN_PRICES sits just under that so a renamed catalog fails
 * instead of publishing a handful of leftovers.
 */
export const IMPACT_MODEL_SLUGS: Record<string, string> = {
  'gpt-6.3-astra': 'gpt-6.3-astra',
  'gemini-3.8-flash': 'gemini-3.8-flash',
  'gpt-6.2-sol': 'gpt-6.2-sol',
  'gpt-6.2-astra': 'gpt-6.2-astra',
  'gpt-6.1-sol': 'openai-gpt-6-1-sol',
  'gpt-6.1-terra': 'gpt-6.1-terra',
  'gpt-6-astra': 'openai-gpt-6-astra',
  'gpt-6-sol': 'openai-gpt-6-sol',
  'gpt-6-luna': 'openai-gpt-6-luna',
  'gpt-5.6-sol': 'gpt-5.6-sol',
  'gpt-5.6-terra': 'gpt-5.6-terra',
  'gpt-5.6-luna': 'gpt-5.6-luna',
  'claude-fable-5-2': 'anthropic-claude-fable-5-2',
  'claude-fable-5-1': 'anthropic-claude-fable-5-1',
  'claude-opus-5-5': 'anthropic-claude-opus-5-5',
  'claude-sonnet-5-5': 'anthropic-claude-sonnet-5-5',
  'claude-sonnet-5': 'anthropic-claude-sonnet-5',
  'claude-opus-5': 'anthropic-claude-opus-5',
  'claude-opus-4-8': 'anthropic-claude-opus-4-8',
  'claude-opus-4-7': 'anthropic-claude-opus-4-7',
  'claude-opus-4-6': 'anthropic-claude-opus-4-6',
  'claude-sonnet-4-6': 'anthropic-claude-sonnet-4-6',
  'claude-haiku-5-5': 'claude-haiku-5.5',
  'claude-haiku-4-5': 'anthropic-claude-haiku-4-5',
  'gemini-4-neon': 'gemini-4-neon',
  'gemini-4-hydrogen': 'gemini-4-hydrogen',
  'gemini-4-carbon': 'gemini-4-carbon',
  'gemini-3.5-flash-lite': 'gemini-3.5-flash-lite',
  'grok-4.7': 'grok-4.7',
  'grok-4.6': 'grok-4.6',
  'grok-4.5': 'grok-4.5',
};

/** Fail loud if a silent payload change shrinks the mapped catalog. */
export const MIN_IMPACT_PRICES = 24;

interface ImpactPricing {
  input?: unknown;
  output?: unknown;
  cached_input?: unknown;
  cache_write?: unknown;
  unit?: unknown;
}

interface ImpactModel {
  id?: unknown;
  pricing?: ImpactPricing;
  context_length?: unknown;
  owned_by?: unknown;
}

interface ImpactPayload {
  object?: unknown;
  data?: unknown;
  currency?: unknown;
}

export interface ParsedImpactCatalog {
  prices: ScrapedPrice[];
  variants: ScrapedPriceVariant[];
  errors: string[];
  skipped: string[];
}

function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function money(value: number): string {
  return value.toFixed(6).replace(/\.?0+$/, '');
}

function asPrice(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return round6(value);
}

function skipReason(id: string, ownedBy: unknown): string | null {
  const owned = typeof ownedBy === 'string' ? ownedBy.toLowerCase() : '';
  if (id === 'auto') return `${id}: router sentinel, not a model`;
  if (id.endsWith('-free') || owned === 'free') return `${id}: free route, not a billed canonical model`;
  if (/uncensored|abliterated/.test(id)) return `${id}: modified variant with no canonical slug`;
  return null;
}

export function parseImpactRelayPayload(payload: ImpactPayload): ParsedImpactCatalog {
  if (!payload || typeof payload !== 'object') {
    throw new Error('pricing payload was not an object');
  }
  if (!Array.isArray(payload.data)) {
    throw new Error('pricing endpoint returned no data array');
  }
  if (payload.currency !== 'USD') {
    throw new Error(`unexpected currency ${String(payload.currency ?? '(missing)')} — expected USD`);
  }

  const prices: ScrapedPrice[] = [];
  const variants: ScrapedPriceVariant[] = [];
  const errors: string[] = [];
  const skipped: string[] = [];
  const seen = new Set<string>();

  for (const raw of payload.data as ImpactModel[]) {
    const id = raw?.id;
    if (typeof id !== 'string' || id.length === 0) {
      errors.push('row missing id');
      continue;
    }
    const priced = raw.pricing;
    if (!priced || typeof priced !== 'object') {
      errors.push(`${id}: missing pricing object`);
      continue;
    }
    if (priced.unit !== 'usd_per_1m_tokens') {
      errors.push(`${id}: unexpected pricing.unit ${String(priced.unit ?? '(missing)')}`);
      continue;
    }

    const reason = skipReason(id, raw.owned_by);
    if (reason) {
      skipped.push(reason);
      continue;
    }

    const slug = IMPACT_MODEL_SLUGS[id];
    if (!slug) {
      skipped.push(`${id}: no canonical model mapping`);
      continue;
    }
    if (seen.has(slug)) {
      errors.push(`${id}: duplicate canonical slug ${slug}`);
      continue;
    }

    const input = asPrice(priced.input);
    const output = asPrice(priced.output);
    if (input === null || output === null) {
      errors.push(`${id}: input/output are not finite numbers`);
      continue;
    }
    if (!validatePrice(input) || !validatePrice(output)) {
      errors.push(`${id}: price out of range $${input}/$${output}`);
      continue;
    }
    if (output < input) {
      errors.push(`${id}: output < input $${output} < $${input}`);
      continue;
    }

    const cached = asPrice(priced.cached_input);
    const cacheWrite = asPrice(priced.cache_write);
    const cachedInput = cached !== null && cached >= 0 && cached <= input ? cached : undefined;
    const notes = [
      'Impact Relay default tier (single public group)',
      cachedInput !== undefined ? `cache read $${money(cachedInput)}/1M` : null,
      cacheWrite !== null && cacheWrite >= 0 ? `cache write $${money(cacheWrite)}/1M` : null,
      typeof raw.context_length === 'number' ? `context ${raw.context_length}` : null,
      IMPACT_RELAY_MODELS_PAGE,
    ].filter(Boolean).join('; ');

    seen.add(slug);
    prices.push({
      modelName: slug,
      modelSlug: slug,
      inputPricePer1M: input,
      outputPricePer1M: output,
      cachedInputPricePer1M: cachedInput,
      isAvailable: true,
      currency: 'USD',
      contextWindow: typeof raw.context_length === 'number' ? raw.context_length : undefined,
      notes,
    });
    variants.push({
      modelName: slug,
      modelSlug: slug,
      variantKey: 'default',
      variantName: 'default',
      variantKind: 'service_group',
      sourceGroupKey: 'default',
      sourceGroupName: 'default',
      sourceUrl: IMPACT_RELAY_MODELS_API,
      inputPricePer1M: input,
      outputPricePer1M: output,
      cachedInputPricePer1M: cachedInput,
      cacheCreatePricePer1M: cacheWrite !== null && cacheWrite >= 0 ? cacheWrite : undefined,
      currency: 'USD',
      priceUnit: 'per_1m_tokens',
      isAvailable: true,
      isPublic: true,
      isSelfService: true,
      isPartnerOnly: false,
      isHeadline: true,
      headlineRank: 0,
      headlineReason: 'Impact Relay publishes one self-service group; that USD per 1M rate is the headline.',
      constraints: {
        vendor_id: id,
        context_length: raw.context_length,
        cache_write: cacheWrite,
      },
      notes,
    });
  }

  return { prices, variants, errors, skipped };
}

// 2026-12-24: both public feeds omitted Claude and Gemini 3.5 Flash Lite.
// Only accept this exact smaller set, with every rate independently matched.
async function confirmReducedCatalog(prices: ScrapedPrice[]): Promise<boolean> {
  const expected = Object.keys(IMPACT_MODEL_SLUGS).filter(id =>
    !id.startsWith('claude-') && id !== 'gemini-3.5-flash-lite');
  if (prices.length !== 18 || expected.length !== prices.length) return false;
  const response = await fetch('https://api.impact-relay.com/v1/pricing/new-api', {
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`Impact Relay pricing confirmation HTTP ${response.status}`);
  const feed = await response.json();
  if (feed?.success !== true || feed.currency !== 'USD' || feed.group_ratio?.default !== 1
    || feed.model_ratio_unit !== '2 USD per 1M input tokens' || !Array.isArray(feed.data)) return false;
  const rows = new Map<string, { model_ratio: number; completion_ratio: number }>();
  for (const row of feed.data) {
    const id = row?.model_name;
    if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(IMPACT_MODEL_SLUGS, id)) continue;
    if (rows.has(id) || row.quota_type !== 0 || !Array.isArray(row.enable_groups)
      || !row.enable_groups.includes('default') || !Number.isFinite(row.model_ratio)
      || !Number.isFinite(row.completion_ratio)) return false;
    rows.set(id, row);
  }
  return rows.size === expected.length && expected.every(id => {
    const rate = rows.get(id);
    const price = prices.find(p => p.modelSlug === IMPACT_MODEL_SLUGS[id]);
    if (!rate || !price) return false;
    const input = rate.model_ratio * 2;
    return Math.abs(price.inputPricePer1M - input) < 1e-9
      && Math.abs(price.outputPricePer1M - input * rate.completion_ratio) < 1e-9;
  });
}

export async function scrapeImpactRelayDynamic(): Promise<ScraperResult> {
  const startTime = Date.now();
  try {
    console.log('🔄 Fetching Impact Relay pricing...');
    const response = await fetch(IMPACT_RELAY_MODELS_API, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'aiplans.dev pricing scraper (+https://aiplans.dev)',
      },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    const payload = await response.json() as ImpactPayload;
    const parsed = parseImpactRelayPayload(payload);
    const errors = [...parsed.errors];

    const reduced = errors.length === 0 && parsed.prices.length < MIN_IMPACT_PRICES
      && await confirmReducedCatalog(parsed.prices);
    if (!reduced && parsed.prices.length < MIN_IMPACT_PRICES) {
      const listed = new Set((payload.data as ImpactModel[]).map(row => String(row?.id ?? '')));
      const gone = Object.keys(IMPACT_MODEL_SLUGS).filter(name => !listed.has(name));
      const unmapped = parsed.skipped.filter(reason => reason.endsWith(': no canonical model mapping'))
        .map(reason => reason.split(':')[0]);
      errors.push(`only ${parsed.prices.length} mapped prices (minimum ${MIN_IMPACT_PRICES}) — catalog or mapping changed; `
        + `unmapped rows: ${unmapped.join(', ') || 'none'}; mapped names no longer listed: ${gone.join(', ') || 'none'}`);
    }

    if (parsed.skipped.length > 0) {
      console.log(`⏭  Skipped ${parsed.skipped.length} rows:`);
      for (const reason of parsed.skipped) console.log(`    - ${reason}`);
    }

    const duration = Date.now() - startTime;
    console.log(`✅ Impact Relay scrape completed in ${duration}ms`);
    console.log(`   - Models priced: ${parsed.prices.length}`);
    console.log(`   - Rows skipped: ${parsed.skipped.length}`);
    console.log(`   - Errors: ${errors.length}`);

    return {
      source: 'Impact Relay',
      success: errors.length === 0 && parsed.prices.length > 0,
      prices: parsed.prices,
      variants: parsed.variants,
      // Suppress automatic retirement while the missing family is under review.
      warnings: reduced ? ['Reduced Impact Relay catalog confirmed by both APIs. Preserve unseen rows for review.'] : undefined,
      errors: errors.length > 0 ? errors : undefined,
    };
  } catch (error) {
    console.error('❌ Impact Relay scrape failed:', error);
    return {
      source: 'Impact Relay',
      success: false,
      prices: [],
      errors: [String(error)],
    };
  }
}

if (require.main === module) {
  void runScraperCli(scrapeImpactRelayDynamic, result => {
    console.log('\n📊 Scrape Result:');
    console.log(JSON.stringify({
      source: result.source,
      success: result.success,
      errors: result.errors,
      count: result.prices.length,
      sample: result.prices.slice(0, 8),
    }, null, 2));
  });
}
