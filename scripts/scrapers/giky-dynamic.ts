/**
 * Giky API scraper — https://gikyapi.com/
 *
 * Public catalog (verified 2026-12-08, no auth):
 *   GET https://gikyapi.com/api/catalog
 *
 * Shape: `{ currency:"USD", models:[{ slug, name, kind:"image"|"video",
 * generationAvailable, updatedAt, prices:[{ revision, amount, unit:"image"|"second",
 * resolution, duration, operation, when }] }] }`.
 *
 * These are native per-image and per-second USD rates. They are written to
 * usage_prices, not api_channel_prices, and they are never rewritten as token
 * prices. operation, resolution, duration, and `when` stay on the row.
 * revision and the catalog updatedAt stay in the note.
 *
 * Only slugs that already have an image or video catalog row are mapped.
 * Family pages that are a different generation (Kling 4.0 vs the Kling 3.0
 * row) or a different billing unit (Seedance's token family vs per-second
 * 2.0/2.5 ids) are skipped. generationAvailable=false is not published.
 *
 * NO FALLBACK DATA — fails loud when the payload shape changes.
 */

import type { ScrapedUsagePrice, ScraperResult } from '../utils/validator';

export const GIKY_CATALOG_API = 'https://gikyapi.com/api/catalog';
const GIKY_DOCS = 'https://gikyapi.com/docs/';

/**
 * Giky slug → existing image/video catalog slug.
 * Checked against src/lib/image-model-catalog.ts and src/lib/ai-vertical-catalog.ts
 * on 2026-12-08. 12 models; the row floor is just under the live price count.
 */
export const GIKY_MODEL_SLUGS: Record<string, string> = {
  'gpt-image-2': 'gpt-image-2',
  'gpt-image-2-5-flare': 'gpt-image-2.5-flare',
  'gpt-image-2-5-sunburst': 'gpt-image-2.5-sunburst',
  'nano-banana': 'gemini-2.5-flash-image',
  'nano-banana-2-1': 'gemini-nano-banana-2.1',
  'nano-banana-pro': 'gemini-3-pro-image',
  'seedream-5-flash': 'seedream-5-0-flash',
  'seedream-5-lite': 'seedream-5-0-lite',
  'seedream-5-pro': 'dola-seedream-5-0-pro',
  'minimax-h3': 'hailuo-video',
  'veo-3-1-standard': 'veo-3-1',
  'wan-3-0': 'wan-video',
};

export const MIN_GIKY_MODELS = 10;
export const MIN_GIKY_ROWS = 280;

interface GikyPrice {
  revision?: unknown;
  amount?: unknown;
  unit?: unknown;
  resolution?: unknown;
  duration?: unknown;
  operation?: unknown;
  when?: unknown;
}

interface GikyModel {
  slug?: unknown;
  name?: unknown;
  kind?: unknown;
  generationAvailable?: unknown;
  updatedAt?: unknown;
  prices?: unknown;
}

interface GikyPayload {
  currency?: unknown;
  models?: unknown;
}

export interface ParsedGikyCatalog {
  usagePrices: ScrapedUsagePrice[];
  errors: string[];
  skipped: string[];
  modelCount: number;
}

function parseAmount(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && /^\d+(\.\d+)?$/.test(value)) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function whenText(when: unknown): string {
  if (!when || typeof when !== 'object' || Array.isArray(when)) return '';
  return Object.keys(when as Record<string, unknown>).sort()
    .map(key => `${key}=${String((when as Record<string, unknown>)[key])}`)
    .join(' ');
}

function priceKind(price: GikyPrice): string {
  const duration = price.unit === 'second' && typeof price.duration === 'number' && price.duration > 0
    ? `${price.duration}s`
    : '';
  return [price.operation, price.resolution, duration, whenText(price.when)].filter(part => part !== '' && part != null).join(' ');
}

export function parseGikyPayload(payload: GikyPayload): ParsedGikyCatalog {
  if (!payload || typeof payload !== 'object') throw new Error('catalog payload was not an object');
  if (payload.currency !== 'USD') throw new Error(`unexpected currency ${String(payload.currency ?? '(missing)')} — expected USD`);
  if (!Array.isArray(payload.models)) throw new Error('catalog returned no models array');

  const usagePrices: ScrapedUsagePrice[] = [];
  const errors: string[] = [];
  const skipped: string[] = [];
  const seen = new Set<string>();
  let modelCount = 0;

  for (const model of payload.models as GikyModel[]) {
    const sourceSlug = typeof model.slug === 'string' ? model.slug : '';
    if (!sourceSlug) {
      errors.push('model missing slug');
      continue;
    }
    // Music is billed per audio item, outside this image/video importer.
    // A mapped model changing kind still needs review.
    if (model.kind === 'music' && !Object.prototype.hasOwnProperty.call(GIKY_MODEL_SLUGS, sourceSlug)) {
      skipped.push(`${sourceSlug}: music outside image/video catalog`);
      continue;
    }
    if (model.kind !== 'image' && model.kind !== 'video') {
      errors.push(`${sourceSlug}: unexpected kind ${String(model.kind ?? '(missing)')}`);
      continue;
    }
    if (typeof model.generationAvailable !== 'boolean') {
      errors.push(`${sourceSlug}: generationAvailable is not a boolean`);
      continue;
    }
    if (!Array.isArray(model.prices)) {
      errors.push(`${sourceSlug}: prices is not an array`);
      continue;
    }
    const catalogSlug = GIKY_MODEL_SLUGS[sourceSlug];
    if (!catalogSlug) {
      skipped.push(`${sourceSlug}: no existing image/video catalog row`);
      continue;
    }
    if (model.generationAvailable !== true) {
      skipped.push(`${sourceSlug}: generationAvailable is false`);
      continue;
    }
    if (model.prices.length === 0) {
      skipped.push(`${sourceSlug}: no published prices`);
      continue;
    }

    let priced = 0;
    for (const price of model.prices as GikyPrice[]) {
      if (price.unit !== 'image' && price.unit !== 'second') {
        errors.push(`${sourceSlug}: unexpected unit ${String(price.unit ?? '(missing)')}`);
        continue;
      }
      if (typeof price.operation !== 'string' || typeof price.resolution !== 'string') {
        errors.push(`${sourceSlug}: price missing operation or resolution`);
        continue;
      }
      if (typeof price.duration !== 'number' || !Number.isFinite(price.duration)) {
        errors.push(`${sourceSlug}: duration is not a number`);
        continue;
      }
      const amount = parseAmount(price.amount);
      if (amount === null || amount < 0 || amount >= 1000) {
        errors.push(`${sourceSlug}: amount ${String(price.amount)} is not a usable USD rate`);
        continue;
      }
      if (typeof price.revision !== 'number') {
        errors.push(`${sourceSlug}: revision is not a number`);
        continue;
      }
      const kind = priceKind(price);
      const identity = `${catalogSlug}|${kind}|${price.unit}`;
      if (seen.has(identity)) {
        errors.push(`${sourceSlug}: duplicate price ${kind}`);
        continue;
      }
      seen.add(identity);
      const updatedAt = typeof model.updatedAt === 'string' ? model.updatedAt : undefined;
      const note = [
        `Giky ${kind}`,
        `revision ${price.revision}`,
        updatedAt ? `source updated_at ${updatedAt}` : null,
        GIKY_DOCS,
      ].filter(Boolean).join('; ');
      usagePrices.push({
        modelName: typeof model.name === 'string' ? model.name : catalogSlug,
        modelSlug: catalogSlug,
        priceKind: kind,
        unit: price.unit,
        price: amount,
        currency: 'USD',
        sourceUrl: GIKY_CATALOG_API,
        notes: note,
        constraints: {
          operation: price.operation,
          resolution: price.resolution,
          duration: price.duration,
          when: price.when ?? null,
          revision: price.revision,
          source_slug: sourceSlug,
          source_kind: model.kind,
          source_updated_at: updatedAt ?? null,
          note,
        },
      });
      priced++;
    }
    if (priced > 0) modelCount++;
  }

  return { usagePrices, errors, skipped, modelCount };
}

export async function scrapeGikyDynamic(): Promise<ScraperResult> {
  const startTime = Date.now();
  try {
    console.log('🔄 Fetching Giky catalog...');
    const response = await fetch(GIKY_CATALOG_API, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'aiplans.dev pricing scraper (+https://aiplans.dev)',
      },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    const payload = await response.json() as GikyPayload;
    const parsed = parseGikyPayload(payload);
    const errors = [...parsed.errors];
    if (parsed.modelCount < MIN_GIKY_MODELS || parsed.usagePrices.length < MIN_GIKY_ROWS) {
      errors.push(`only ${parsed.modelCount} models / ${parsed.usagePrices.length} rates (minimum ${MIN_GIKY_MODELS} models and ${MIN_GIKY_ROWS} rates) — catalog or mapping changed`);
    }
    console.log(`✅ Giky scrape completed in ${Date.now() - startTime}ms`);
    console.log(`   - Models priced: ${parsed.modelCount}`);
    console.log(`   - Usage rates: ${parsed.usagePrices.length}`);
    for (const reason of parsed.skipped) console.log(`   - Skipped model: ${reason}`);
    console.log(`   - Skipped: ${parsed.skipped.length}`);
    console.log(`   - Errors: ${errors.length}`);
    return {
      source: 'Giky',
      success: errors.length === 0 && parsed.usagePrices.length > 0,
      prices: [],
      usagePrices: parsed.usagePrices,
      errors: errors.length > 0 ? errors : undefined,
    };
  } catch (error) {
    console.error('❌ Giky scrape failed:', error);
    return { source: 'Giky', success: false, prices: [], errors: [String(error)] };
  }
}

if (require.main === module) {
  scrapeGikyDynamic().then(result => {
    console.log(JSON.stringify({
      source: result.source,
      success: result.success,
      errors: result.errors,
      models: new Set(result.usagePrices?.map(row => row.modelSlug)).size,
      rates: result.usagePrices?.length ?? 0,
      sample: result.usagePrices?.slice(0, 4),
    }, null, 2));
    process.exitCode = result.success && (result.usagePrices?.length ?? 0) > 0 ? 0 : 1;
  }).catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
