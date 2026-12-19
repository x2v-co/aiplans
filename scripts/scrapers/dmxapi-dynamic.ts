/**
 * DMXAPI / 大模型API Scraper - Dynamic fetching from public RMB pricing API.
 *
 * 2026-12-19: The old /api/pricing endpoint now returns HTTP 403
 * ("pricing is disabled"). The public pricing page https://www.dmxapi.cn/rmb
 * loads https://www.dmxapi.cn/api/dmxapi/rmb/pricing/public (HTTP 200, no auth).
 *
 * For simple single-tier expressions `tier("base", p * A + c * B ...)`, the
 * coefficients are DMXAPI's published CNY per 1M token prices (含税6%).
 * Tiered (`len <= ...`), time-of-day (`hour(...)`), per-request (`fixed(...)`),
 * `u("...tokens")`, non-text, and hidden models are skipped.
 *
 * NO FALLBACK DATA - Fails cleanly when scraping fails.
 */

import { normalizeModelName, validatePrice, type ScrapedPrice, type ScraperResult } from '../utils/validator';

export const DMXAPI_PRICING_URL = 'https://www.dmxapi.cn/rmb';
export const DMXAPI_PUBLIC_API_URL = 'https://www.dmxapi.cn/api/dmxapi/rmb/pricing/public';
const DMXAPI_SOURCE = 'DMXAPI';
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

export interface DMXAPIModelEntry {
  key?: unknown;
  name?: unknown;
  supplier?: unknown;
  tags?: unknown;
  hidden?: unknown;
}

export interface DMXAPIPublicPayload {
  success?: unknown;
  data?: {
    currency?: unknown;
    billingExpr?: Record<string, unknown>;
    models?: DMXAPIModelEntry[];
    modelParams?: Record<string, { context_length?: unknown } | undefined>;
  };
}

export interface ParsedBaseTierExpr {
  input: number;
  output: number;
  cached?: number;
}

/**
 * Parse a single base-tier linear token billing expression:
 *   tier("base", p * A + c * B [+ cr * C ...])
 * Rejects tiered (`len <= ...`), time-of-day (`hour(...)`), per-request
 * (`fixed(...)`), `u("...tokens")`, non-base tiers, or malformed formulas.
 */
export function parseDMXAPIBaseExpr(expr: unknown): ParsedBaseTierExpr | null {
  if (typeof expr !== 'string') return null;
  const trimmed = expr.trim();
  const outer = trimmed.match(/^tier\s*\(\s*"base"\s*,\s*([^()]+)\s*\)$/);
  if (!outer) return null;

  const body = outer[1].trim();
  if (!body) return null;

  const coeffs = new Map<string, number>();
  for (const rawTerm of body.split('+')) {
    const term = rawTerm.trim();
    const match = term.match(/^([a-zA-Z][a-zA-Z0-9_]*)\s*\*\s*(\d+(?:\.\d+)?)$/);
    if (!match) return null;
    const variable = match[1];
    const value = Number(match[2]);
    if (!Number.isFinite(value) || coeffs.has(variable)) return null;
    coeffs.set(variable, value);
  }

  const input = coeffs.get('p');
  const output = coeffs.get('c');
  if (input == null || output == null) return null;

  const cached = coeffs.get('cr');
  return { input, output, cached };
}

/**
 * Pure parser for the DMXAPI public RMB pricing JSON payload.
 */
export function parseDMXAPIPublicPricing(payload: DMXAPIPublicPayload): ScrapedPrice[] {
  if (payload?.success !== true) return [];
  const data = payload.data;
  if (!data || !Array.isArray(data.models) || !data.billingExpr || typeof data.billingExpr !== 'object') {
    return [];
  }
  if (data.currency != null && data.currency !== 'CNY') {
    return [];
  }

  const prices: ScrapedPrice[] = [];
  const seen = new Set<string>();

  for (const model of data.models) {
    if (!model || model.hidden === true) continue;
    if (!Array.isArray(model.tags) || !model.tags.includes('文本')) continue;
    const key = typeof model.key === 'string' ? model.key.trim() : '';
    if (!key) continue;

    const parsed = parseDMXAPIBaseExpr(data.billingExpr[key]);
    if (!parsed) continue;

    const { input, output, cached } = parsed;
    if (input <= 0 || output <= 0 || !validatePrice(input) || !validatePrice(output)) continue;

    const modelName = normalizeModelName(key).toLowerCase();
    if (!modelName || seen.has(modelName)) continue;
    seen.add(modelName);

    const rawCtx = data.modelParams?.[key]?.context_length;
    const parsedCtx = typeof rawCtx === 'number' ? rawCtx : Number(rawCtx);
    const contextWindow = Number.isFinite(parsedCtx) && parsedCtx > 0 ? parsedCtx : undefined;

    const cachedInputPricePer1M =
      cached != null && validatePrice(cached) ? cached : undefined;

    prices.push({
      modelName,
      modelSlug: modelName.replace(/\s+/g, '-'),
      inputPricePer1M: input,
      outputPricePer1M: output,
      cachedInputPricePer1M,
      contextWindow,
      isAvailable: true,
      currency: 'CNY',
    });
  }

  return prices;
}

export async function scrapeDMXAPIDynamic(): Promise<ScraperResult> {
  try {
    const res = await fetch(DMXAPI_PUBLIC_API_URL, {
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept': 'application/json',
        'Referer': DMXAPI_PRICING_URL,
      },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      return {
        source: DMXAPI_SOURCE,
        success: false,
        prices: [],
        errors: [`DMXAPI public pricing endpoint returned HTTP ${res.status}`],
      };
    }

    const payload = (await res.json()) as DMXAPIPublicPayload;
    if (payload?.success !== true) {
      return {
        source: DMXAPI_SOURCE,
        success: false,
        prices: [],
        errors: ['DMXAPI public pricing endpoint returned success!=true'],
      };
    }

    const prices = parseDMXAPIPublicPricing(payload);
    if (prices.length === 0) {
      return {
        source: DMXAPI_SOURCE,
        success: false,
        prices: [],
        errors: ['No text model prices could be extracted from DMXAPI public pricing endpoint'],
      };
    }

    return {
      source: DMXAPI_SOURCE,
      success: true,
      prices,
    };
  } catch (error) {
    return {
      source: DMXAPI_SOURCE,
      success: false,
      prices: [],
      errors: [`Failed to fetch DMXAPI public pricing endpoint: ${String(error)}`],
    };
  }
}

if (require.main === module) {
  scrapeDMXAPIDynamic().then(result => {
    console.log(JSON.stringify(result, null, 2));
  });
}
