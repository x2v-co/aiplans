import type { ScrapedPrice, ScrapedPriceVariant, ScraperResult } from '../utils/validator';
import { validatePrice } from '../utils/validator';
import { runScraperCli } from './lib/cli-exit';

const API = 'https://kunavo.com/pricing.json';

// Reviewed API IDs → existing aiplans model pages (2026-12-19).
// The catalog uses both dots and dashes and only some slugs have a vendor prefix.
export const kunavoSlugs: ReadonlyMap<string, string> = new Map([
  ['claude-fable-5', 'anthropic-claude-fable-5'],
  ['claude-fable-5-1', 'anthropic-claude-fable-5-1'],
  ['claude-fable-5-2', 'anthropic-claude-fable-5-2'],
  ['claude-haiku-4-5', 'anthropic-claude-haiku-4-5'],
  ['claude-haiku-5-5', 'claude-haiku-5.5'],
  ['claude-opus-4-6', 'anthropic-claude-opus-4-6'],
  ['claude-opus-4-7', 'anthropic-claude-opus-4-7'],
  ['claude-opus-4-8', 'anthropic-claude-opus-4-8'],
  ['claude-opus-5', 'anthropic-claude-opus-5'],
  ['claude-opus-5-5', 'anthropic-claude-opus-5-5'],
  ['claude-sonnet-4-6', 'anthropic-claude-sonnet-4-6'],
  ['claude-sonnet-5', 'anthropic-claude-sonnet-5'],
  ['claude-sonnet-5-5', 'anthropic-claude-sonnet-5-5'],
  ['gpt-5-5', 'gpt-5.5'],
  ['gpt-5-6-sol', 'gpt-5.6-sol'],
  ['gpt-5-6-terra', 'gpt-5.6-terra'],
  ['gpt-6-astra', 'openai-gpt-6-astra'],
  ['gpt-6-luna', 'openai-gpt-6-luna'],
  ['gpt-6-sol', 'openai-gpt-6-sol'],
  ['gpt-6-1-sol', 'openai-gpt-6-1-sol'],
  ['gpt-6-1-terra', 'gpt-6.1-terra'],
  ['gpt-6-2-astra', 'gpt-6.2-astra'],
  ['gpt-6-2-sol', 'gpt-6.2-sol'],
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function rate(value: unknown, label: string): number {
  if (typeof value !== 'number' || !validatePrice(value)) throw new Error('Invalid ' + label);
  return value;
}

function rates(id: string, p: Record<string, unknown>) {
  const inputPricePer1M = rate(p.input, id + ' input');
  const outputPricePer1M = rate(p.output, id + ' output');
  const cachedInputPricePer1M = p.cache_read == null ? null : rate(p.cache_read, id + ' cache read');
  const cacheCreatePricePer1M = p.cache_write == null ? undefined : rate(p.cache_write, id + ' cache write');
  if (!inputPricePer1M || outputPricePer1M < inputPricePer1M ||
      (cachedInputPricePer1M !== null && cachedInputPricePer1M > inputPricePer1M)) {
    throw new Error('Unexpected token rates for ' + id);
  }
  return { inputPricePer1M, outputPricePer1M, cachedInputPricePer1M, cacheCreatePricePer1M };
}

export function parseKunavo(payload: unknown): ScraperResult {
  if (!isRecord(payload) || payload.object !== 'pricing' || payload.currency !== 'USD' || !Array.isArray(payload.models)) {
    throw new Error('Expected Kunavo USD pricing catalog');
  }
  const prices: ScrapedPrice[] = [];
  const variants: ScrapedPriceVariant[] = [];
  const seen = new Set<string>();
  for (const row of payload.models) {
    if (!isRecord(row) || typeof row.id !== 'string') continue;
    const id = row.id;
    const modelSlug = kunavoSlugs.get(id);
    if (!modelSlug) continue;
    if (seen.has(modelSlug)) throw new Error('Duplicate Kunavo model: ' + id);
    seen.add(modelSlug);
    const p = row.pricing;
    const vendor = id.startsWith('claude-') ? 'Anthropic' : 'OpenAI';
    if (row.vendor !== vendor || row.category !== 'text' || row.endpoint !== 'chat' ||
        !isRecord(p) || p.unit !== 'per_1m_tokens' || p.tiers != null || p.per_unit != null) {
      throw new Error('Unexpected model or billing unit for ' + id);
    }
    const { cacheCreatePricePer1M, ...standard } = rates(id, p);
    const long = p.long_context;
    if (long !== null && !isRecord(long)) throw new Error('Invalid long_context for ' + id);
    const limit = long?.above_input_tokens;
    if (long && (typeof limit !== 'number' || !Number.isSafeInteger(limit) || limit <= 0)) {
      throw new Error('Invalid input threshold for ' + id);
    }
    const model = { modelName: id, modelSlug, currency: 'USD' as const, isAvailable: true };
    const variant = { ...model, isPublic: true, isSelfService: true, isPartnerOnly: false,
      sourceUrl: API, priceUnit: 'per_1m_tokens' };
    prices.push({
      ...model, ...standard,
      notes: 'Kunavo ' + id + (long ? ' up to ' + limit + ' input tokens' : '') + ' — ' + API,
    });
    variants.push({
      ...variant, ...standard, cacheCreatePricePer1M, isHeadline: true, headlineRank: 0,
      variantKind: long ? 'context_band' : 'default_route',
      variantKey: long ? 'prompt-le-' + limit : 'default',
      variantName: long ? 'Input <= ' + limit + ' tokens' : id,
      constraints: long ? { prompt_tokens_lte: limit } : {},
    });
    if (long) {
      variants.push({
        ...variant, ...rates(id, long), isHeadline: false,
        variantKind: 'context_band', variantKey: 'prompt-gt-' + limit,
        variantName: 'Input > ' + limit + ' tokens', constraints: { prompt_tokens_gt: limit },
      });
    }
  }
  const missing = [...kunavoSlugs.values()].filter(slug => !seen.has(slug));
  // 2026-12-25: pricing.json omitted Luna alone. A warning prevents retirement
  // of unseen prices and variants. Never mark the absent quote as verified.
  if (missing.length === 1 && missing[0] === 'openai-gpt-6-luna') {
    return { source: 'Kunavo', success: true, prices, variants,
      warnings: ['Kunavo omitted gpt-6-luna. Preserve the previous quote for review.'] };
  }
  if (missing.length) throw new Error('Missing Kunavo models: ' + missing.join(', '));
  return { source: 'Kunavo', success: true, prices, variants };
}

export async function scrapeKunavoDynamic(): Promise<ScraperResult> {
  try {
    const response = await fetch(API, { signal: AbortSignal.timeout(20_000), redirect: 'error' });
    if (!response.ok) throw new Error('Kunavo HTTP ' + response.status);
    return parseKunavo(await response.json());
  } catch (error) {
    return { source: 'Kunavo', success: false, prices: [], errors: [String(error)] };
  }
}

if (require.main === module) {
  void runScraperCli(scrapeKunavoDynamic, result => {
    console.log({ prices: result.prices.length, variants: result.variants?.length, errors: result.errors });
  });
}
