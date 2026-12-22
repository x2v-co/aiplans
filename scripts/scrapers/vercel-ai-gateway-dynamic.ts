/**
 * Vercel AI Gateway public catalog scraper.
 *
 * Source: GET https://ai-gateway.vercel.sh/v1/models (public JSON, no auth).
 * Prices are published as USD-per-token decimal strings and converted to USD
 * per 1M tokens. Only `language` and `evaluation` entries with `pricing.input`
 * are included. Variants and row notes are omitted so manually maintained
 * upstream variants and provenance notes on existing rows are preserved.
 *
 * NO FALLBACK DATA — fails closed when the payload shape or pricing breaks.
 */

import type { ScrapedPrice, ScraperResult } from '../utils/validator';
import { validatePrice } from '../utils/validator';
import { runScraperCli } from './lib/cli-exit';

export const VERCEL_AI_GATEWAY_MODELS_URL = 'https://ai-gateway.vercel.sh/v1/models';
export const VERCEL_AI_GATEWAY_SOURCE = 'Vercel AI Gateway';

/** Explicit gateway id -> existing site models.slug mappings. */
export const VERCEL_AI_GATEWAY_MODEL_SLUGS: Record<string, string> = {
  'humansand/ampersand-v0.1': 'humansand-ampersand-v0-1',
  'baseten/elephant-1': 'baseten-elephant-1',
  'baseten/mammoth-1': 'baseten-mammoth-1',
  'deepseek/deepseek-v4.1-flash': 'deepseek-v4.1-flash',
  'elorian/glimpse': 'elorian-glimpse',
  'google/gemini-4-carbon': 'gemini-4-carbon',
  'google/gemini-decision-1': 'gemini-decision-1',
  'liquid/d1': 'liquid-d1',
  'liquid/d1-ultra': 'liquid-d1-ultra',
  'inception/mercury-3': 'inception-mercury-3',
  'nvidia/nemotron-3.5-lightning-free': 'nemotron-3.5-lightning',
  'perplexity/pplx-decider-v1.2': 'perplexity-pplx-decider-v1-2',
  'perplexity/pplx-decider-flash-v1.2': 'perplexity-pplx-decider-flash-v1-2',
  'perplexity/pplx-decider-v1.3': 'perplexity-pplx-decider-v1-3',
  'perplexity/pplx-decider-flash-v1.3': 'perplexity-pplx-decider-flash-v1-3',
};

/**
 * Gateway model IDs skipped so they do not overwrite manually maintained or
 * separately mapped channel rows:
 * - nvidia/nemotron-3.5-lightning: paid ID whose default slug collides with
 *   the free channel row mapped explicitly above.
 * - reflection/beam: top-level pricing is a varies_by_provider aggregate; the
 *   site row reflection-beam-1-0-501b-a23b is maintained per upstream provider
 *   (upstream-reflection headline plus nebius/togetherai/baseten variants).
 */
const SKIPPED_GATEWAY_IDS = new Set<string>([
  'nvidia/nemotron-3.5-lightning',
  'reflection/beam',
]);

interface VercelGatewayModel {
  id?: unknown;
  type?: unknown;
  context_window?: unknown;
  pricing?: {
    input?: unknown;
    output?: unknown;
    input_cache_read?: unknown;
  };
}

interface VercelGatewayPayload {
  data?: unknown;
}

export interface VercelFetchOptions {
  fetchImpl?: typeof fetch;
}

function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function parsePerTokenUsdToPer1M(raw: unknown, label: string): number {
  if (typeof raw !== 'string' && typeof raw !== 'number') {
    throw new Error(`${label}: expected numeric string/number, got ${typeof raw}`);
  }
  const text = typeof raw === 'string' ? raw.trim() : String(raw);
  if (!text || !/^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(text)) {
    throw new Error(`${label}: invalid decimal price "${text}"`);
  }
  const perToken = Number(text);
  if (!Number.isFinite(perToken) || perToken < 0) {
    throw new Error(`${label}: non-finite or negative price "${text}"`);
  }
  const per1M = round6(perToken * 1e6);
  if (!validatePrice(per1M)) {
    throw new Error(`${label}: per-1M price $${per1M} out of valid range`);
  }
  return per1M;
}

export function resolveVercelGatewaySlug(id: string): string {
  const mapped = VERCEL_AI_GATEWAY_MODEL_SLUGS[id];
  if (mapped) return mapped;
  const slashIndex = id.indexOf('/');
  const suffix = slashIndex >= 0 ? id.slice(slashIndex + 1) : id;
  return suffix.trim().toLowerCase().replace(/\//g, '-');
}

export function parseVercelAiGatewayPayload(payload: VercelGatewayPayload): ScrapedPrice[] {
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.data)) {
    throw new Error('Vercel AI Gateway payload missing data array');
  }

  const prices: ScrapedPrice[] = [];
  const seenSlugs = new Set<string>();

  for (const entry of payload.data as VercelGatewayModel[]) {
    if (!entry || typeof entry !== 'object') {
      throw new Error('Vercel AI Gateway data contains a non-object entry');
    }
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const type = typeof entry.type === 'string' ? entry.type.trim() : '';
    if (!id) {
      throw new Error('Vercel AI Gateway entry missing id');
    }
    if (type !== 'language' && type !== 'evaluation') continue;
    if (SKIPPED_GATEWAY_IDS.has(id)) continue;

    const pricing = entry.pricing;
    if (!pricing || typeof pricing !== 'object') continue;
    if (pricing.input === undefined || pricing.input === null || pricing.input === '') continue;

    const inputPricePer1M = parsePerTokenUsdToPer1M(pricing.input, `${id}.pricing.input`);
    const outputPricePer1M =
      pricing.output === undefined || pricing.output === null || pricing.output === ''
        ? 0
        : parsePerTokenUsdToPer1M(pricing.output, `${id}.pricing.output`);

    if (inputPricePer1M > 0 && outputPricePer1M > 0 && outputPricePer1M < inputPricePer1M) {
      throw new Error(`${id}: output ($${outputPricePer1M}) < input ($${inputPricePer1M})`);
    }

    let cachedInputPricePer1M: number | undefined;
    if (
      pricing.input_cache_read !== undefined &&
      pricing.input_cache_read !== null &&
      pricing.input_cache_read !== ''
    ) {
      const cached = parsePerTokenUsdToPer1M(
        pricing.input_cache_read,
        `${id}.pricing.input_cache_read`,
      );
      if (cached <= inputPricePer1M) {
        cachedInputPricePer1M = cached;
      }
    }

    const modelSlug = resolveVercelGatewaySlug(id);
    if (!modelSlug || seenSlugs.has(modelSlug)) continue;
    seenSlugs.add(modelSlug);

    const contextWindow =
      typeof entry.context_window === 'number' &&
      Number.isFinite(entry.context_window) &&
      entry.context_window > 0
        ? Math.round(entry.context_window)
        : undefined;

    prices.push({
      modelName: id,
      modelSlug,
      inputPricePer1M,
      outputPricePer1M,
      ...(cachedInputPricePer1M !== undefined ? { cachedInputPricePer1M } : {}),
      ...(contextWindow !== undefined ? { contextWindow } : {}),
      isAvailable: true,
      currency: 'USD',
    });
  }

  if (prices.length === 0) {
    throw new Error('No language/evaluation models with input pricing found in Vercel AI Gateway payload');
  }

  return prices;
}

export async function scrapeVercelAiGatewayDynamic(
  options: VercelFetchOptions = {},
): Promise<ScraperResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(VERCEL_AI_GATEWAY_MODELS_URL, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'aiplans.dev pricing scraper (+https://aiplans.dev)',
      },
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    const payload = (await response.json()) as VercelGatewayPayload;
    const prices = parseVercelAiGatewayPayload(payload);
    return {
      source: VERCEL_AI_GATEWAY_SOURCE,
      success: true,
      prices,
    };
  } catch (error) {
    return {
      source: VERCEL_AI_GATEWAY_SOURCE,
      success: false,
      prices: [],
      errors: [error instanceof Error ? error.message : String(error)],
    };
  }
}

if (require.main === module) {
  void runScraperCli(
    () => scrapeVercelAiGatewayDynamic(),
    result => console.log(JSON.stringify(result, null, 2)),
  );
}
