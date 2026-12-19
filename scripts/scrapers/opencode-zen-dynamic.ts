/**
 * OpenCode Zen pay-as-you-go catalog scraper.
 *
 * Source: GET https://opencode.ai/zen/v1/models (public JSON, no auth).
 * Text prices in `cost.text` are already in USD per 1M tokens.
 * Only `type === 'chat'` models with text input/output prices are extracted.
 *
 * Existing site channel row for `deepseek-v4.1-flash` on OpenCode Zen tracks
 * the free endpoint (`deepseek-v4.1-flash-free`), so `deepseek-v4.1-flash-free`
 * maps to `deepseek-v4.1-flash` while the paid `deepseek-v4.1-flash` entry is
 * omitted to prevent overwriting the free channel row. Other `-free` models
 * retain their own model IDs.
 *
 * NO FALLBACK DATA — fails closed when payload structure or prices break.
 */

import type { ScrapedPrice, ScraperResult } from '../utils/validator';
import { validatePrice } from '../utils/validator';
import { runScraperCli } from './lib/cli-exit';

export const OPENCODE_ZEN_MODELS_URL = 'https://opencode.ai/zen/v1/models';
export const OPENCODE_ZEN_SOURCE = 'OpenCode Zen';

export const OPENCODE_ZEN_MODEL_SLUGS: Record<string, string> = {
  'deepseek-v4.1-flash-free': 'deepseek-v4.1-flash',
};

const SKIPPED_ZEN_IDS = new Set<string>([
  'deepseek-v4.1-flash',
]);

interface OpenCodeZenModel {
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
  };
}

interface OpenCodeZenPayload {
  data?: unknown;
}

export interface OpenCodeZenFetchOptions {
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

export function resolveOpenCodeZenSlug(id: string): string {
  return OPENCODE_ZEN_MODEL_SLUGS[id] ?? id.toLowerCase().replace(/\//g, '-');
}

export function parseOpenCodeZenPayload(payload: OpenCodeZenPayload): ScrapedPrice[] {
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.data)) {
    throw new Error('OpenCode Zen payload missing data array');
  }

  const prices: ScrapedPrice[] = [];
  const seen = new Set<string>();

  for (const entry of payload.data as OpenCodeZenModel[]) {
    if (!entry || typeof entry !== 'object') {
      throw new Error('OpenCode Zen payload contains a non-object entry');
    }
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const type = typeof entry.type === 'string' ? entry.type.trim() : '';
    if (!id) throw new Error('OpenCode Zen entry missing id');
    if (type !== 'chat') continue;
    if (SKIPPED_ZEN_IDS.has(id)) continue;

    const textCost = entry.cost?.text;
    if (
      !textCost ||
      typeof textCost !== 'object' ||
      textCost.input?.price === undefined ||
      textCost.output?.price === undefined
    ) {
      continue;
    }

    const inputPricePer1M = requirePrice(textCost.input.price, `${id}.cost.text.input.price`);
    const outputPricePer1M = requirePrice(textCost.output.price, `${id}.cost.text.output.price`);
    if (inputPricePer1M > 0 && outputPricePer1M > 0 && outputPricePer1M < inputPricePer1M) {
      throw new Error(`${id}: output ($${outputPricePer1M}) < input ($${inputPricePer1M})`);
    }

    let cachedInputPricePer1M: number | undefined;
    if (textCost.input.cache?.read !== undefined && textCost.input.cache.read !== null) {
      const cached = requirePrice(textCost.input.cache.read, `${id}.cost.text.input.cache.read`);
      if (cached <= inputPricePer1M) {
        cachedInputPricePer1M = cached;
      }
    }

    const modelSlug = resolveOpenCodeZenSlug(id);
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
  }

  if (prices.length === 0) {
    throw new Error('No chat models with text pricing found in OpenCode Zen payload');
  }

  return prices;
}

export async function scrapeOpenCodeZenDynamic(
  options: OpenCodeZenFetchOptions = {},
): Promise<ScraperResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(OPENCODE_ZEN_MODELS_URL, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'aiplans.dev pricing scraper (+https://aiplans.dev)',
      },
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    const payload = (await response.json()) as OpenCodeZenPayload;
    const prices = parseOpenCodeZenPayload(payload);
    return {
      source: OPENCODE_ZEN_SOURCE,
      success: true,
      prices,
    };
  } catch (error) {
    return {
      source: OPENCODE_ZEN_SOURCE,
      success: false,
      prices: [],
      errors: [error instanceof Error ? error.message : String(error)],
    };
  }
}

if (require.main === module) {
  void runScraperCli(
    () => scrapeOpenCodeZenDynamic(),
    result => console.log(JSON.stringify(result, null, 2)),
  );
}
