/**
 * OpenCode Go inference catalog scraper.
 *
 * Source: GET https://opencode.ai/inference/go/v1/models (public JSON, no auth).
 * Text prices in `cost.text` are already in USD per 1M tokens.
 * Only `type === 'chat'` models are extracted. Models with UTC peak-hour
 * multipliers (e.g. DeepSeek 2x peak) use the base (off-peak) rate as headline
 * and emit `off-peak` + `peak` variants matching existing DB variant keys.
 *
 * NO FALLBACK DATA — fails closed when payload structure or prices break.
 */

import type { ScrapedPrice, ScrapedPriceVariant, ScraperResult } from '../utils/validator';
import { validatePrice } from '../utils/validator';
import { runScraperCli } from './lib/cli-exit';

export const OPENCODE_GO_MODELS_URL = 'https://opencode.ai/inference/go/v1/models';
export const OPENCODE_GO_SOURCE = 'OpenCode Go';

interface OpenCodeMultiplier {
  when?: Record<string, unknown>;
  factor?: unknown;
}

interface OpenCodeModel {
  id?: unknown;
  type?: unknown;
  limit?: {
    context?: unknown;
  };
  cost?: {
    text?: {
      input?: {
        price?: unknown;
        cache?: {
          read?: unknown;
        };
      };
      output?: {
        price?: unknown;
      };
    };
    multipliers?: unknown;
  };
}

interface OpenCodePayload {
  data?: unknown;
}

export interface OpenCodeGoFetchOptions {
  fetchImpl?: typeof fetch;
}

function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function requirePrice(raw: unknown, label: string): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    throw new Error(`${label}: expected finite number, got ${String(raw)}`);
  }
  const value = round6(raw);
  if (!validatePrice(value)) {
    throw new Error(`${label}: price $${value} out of valid range`);
  }
  return value;
}

function extractPeakMultiplierFactor(multipliers: unknown): number | null {
  if (!Array.isArray(multipliers)) return null;
  for (const item of multipliers as OpenCodeMultiplier[]) {
    if (!item || typeof item !== 'object') continue;
    const when = item.when;
    if (!when || typeof when !== 'object') continue;
    const serialized = JSON.stringify(when);
    if (!serialized.includes('utc_hours') && !serialized.includes('utc_days')) continue;
    const factor =
      typeof item.factor === 'number'
        ? item.factor
        : item.factor && typeof item.factor === 'object' && typeof (item.factor as { text?: unknown }).text === 'number'
          ? (item.factor as { text: number }).text
          : null;
    if (factor !== null && Number.isFinite(factor) && factor > 1) {
      return factor;
    }
  }
  return null;
}

export function parseOpenCodeGoPayload(payload: OpenCodePayload): {
  prices: ScrapedPrice[];
  variants: ScrapedPriceVariant[];
} {
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.data)) {
    throw new Error('OpenCode Go payload missing data array');
  }

  const prices: ScrapedPrice[] = [];
  const variants: ScrapedPriceVariant[] = [];
  const seen = new Set<string>();

  for (const entry of payload.data as OpenCodeModel[]) {
    if (!entry || typeof entry !== 'object') {
      throw new Error('OpenCode Go payload contains a non-object entry');
    }
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const type = typeof entry.type === 'string' ? entry.type.trim() : '';
    if (!id) throw new Error('OpenCode Go entry missing id');
    if (type !== 'chat') continue;

    const textCost = entry.cost?.text;
    if (!textCost || typeof textCost !== 'object') {
      throw new Error(`OpenCode Go chat model ${id} missing cost.text`);
    }

    const inputPricePer1M = requirePrice(textCost.input?.price, `${id}.cost.text.input.price`);
    const outputPricePer1M = requirePrice(textCost.output?.price, `${id}.cost.text.output.price`);
    if (inputPricePer1M > 0 && outputPricePer1M > 0 && outputPricePer1M < inputPricePer1M) {
      throw new Error(`${id}: output ($${outputPricePer1M}) < input ($${inputPricePer1M})`);
    }

    let cachedInputPricePer1M: number | undefined;
    if (textCost.input?.cache?.read !== undefined && textCost.input.cache.read !== null) {
      const cached = requirePrice(textCost.input.cache.read, `${id}.cost.text.input.cache.read`);
      if (cached <= inputPricePer1M) {
        cachedInputPricePer1M = cached;
      }
    }

    const modelSlug = id.toLowerCase().replace(/\//g, '-');
    if (seen.has(modelSlug)) continue;
    seen.add(modelSlug);

    const contextWindow =
      typeof entry.limit?.context === 'number' &&
      Number.isFinite(entry.limit.context) &&
      entry.limit.context > 0
        ? Math.round(entry.limit.context)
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

    const peakFactor = extractPeakMultiplierFactor(entry.cost?.multipliers);
    if (peakFactor !== null) {
      const peakInput = round6(inputPricePer1M * peakFactor);
      const peakOutput = round6(outputPricePer1M * peakFactor);
      const peakCached =
        cachedInputPricePer1M !== undefined ? round6(cachedInputPricePer1M * peakFactor) : undefined;

      variants.push(
        {
          modelName: id,
          modelSlug,
          variantKey: 'off-peak',
          variantName: 'Off-peak',
          variantKind: 'time_window',
          sourceUrl: OPENCODE_GO_MODELS_URL,
          inputPricePer1M,
          outputPricePer1M,
          ...(cachedInputPricePer1M !== undefined ? { cachedInputPricePer1M } : {}),
          currency: 'USD',
          priceUnit: 'per_1m_tokens',
          isAvailable: true,
          isPublic: true,
          isSelfService: true,
          isPartnerOnly: false,
          isHeadline: true,
          headlineRank: 0,
          headlineReason: 'OpenCode Go base (off-peak) token rate.',
        },
        {
          modelName: id,
          modelSlug,
          variantKey: 'peak',
          variantName: 'Peak',
          variantKind: 'time_window',
          sourceUrl: OPENCODE_GO_MODELS_URL,
          inputPricePer1M: peakInput,
          outputPricePer1M: peakOutput,
          ...(peakCached !== undefined ? { cachedInputPricePer1M: peakCached } : {}),
          currency: 'USD',
          priceUnit: 'per_1m_tokens',
          isAvailable: true,
          isPublic: true,
          isSelfService: true,
          isPartnerOnly: false,
          isHeadline: false,
          headlineRank: 1,
          constraints: { multiplier_factor: peakFactor },
        },
      );
    }
  }

  if (prices.length === 0) {
    throw new Error('No chat models found in OpenCode Go payload');
  }

  return { prices, variants };
}

export async function scrapeOpenCodeGoDynamic(
  options: OpenCodeGoFetchOptions = {},
): Promise<ScraperResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(OPENCODE_GO_MODELS_URL, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'aiplans.dev pricing scraper (+https://aiplans.dev)',
      },
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    const payload = (await response.json()) as OpenCodePayload;
    const { prices, variants } = parseOpenCodeGoPayload(payload);
    return {
      source: OPENCODE_GO_SOURCE,
      success: true,
      prices,
      ...(variants.length > 0 ? { variants } : {}),
    };
  } catch (error) {
    return {
      source: OPENCODE_GO_SOURCE,
      success: false,
      prices: [],
      errors: [error instanceof Error ? error.message : String(error)],
    };
  }
}

if (require.main === module) {
  void runScraperCli(
    () => scrapeOpenCodeGoDynamic(),
    result => console.log(JSON.stringify(result, null, 2)),
  );
}
