/**
 * Liquid AI Hosted API pricing scraper.
 *
 * Source: GET https://www.liquid.ai/pricing (Next.js server-rendered HTML).
 * Each hosted model is rendered in a list item with an `<h3>` heading and
 * spans labelled with `sr-only` markers (`Input`, `cached`, `Output`) in
 * `$X / MTok` units.
 *
 * Multimodal audio models (LFM3-Audio-2B, LFM3-Omni-2B) publish separate
 * Audio modality rows and are skipped. Vision-language LFM3-VL-2B publishes
 * identical Text/Image input pricing with text output on its Text row, so its
 * Text row is used.
 *
 * NO FALLBACK DATA — fails closed when the hosted model list or price markup breaks.
 */

import type { ScrapedPrice, ScraperResult } from '../utils/validator';
import { validatePrice } from '../utils/validator';
import { runScraperCli } from './lib/cli-exit';

export const LIQUID_PRICING_URL = 'https://www.liquid.ai/pricing';
export const LIQUID_SOURCE = 'Liquid';

export const LIQUID_MODEL_SLUGS: Record<string, string> = {
  'LFM2.5-24B-A2B': 'liquid-lfm-2-5-24b-a2b',
  'LFM3-1.7B': 'liquid-lfm-3-1-7b',
  'LFM3-VL-2B': 'liquid-lfm3-vl-2b',
  'd1.3': 'liquid-d1-3',
  'd1.3-ultra': 'liquid-d1-3-ultra',
};

export interface LiquidFetchOptions {
  fetchImpl?: typeof fetch;
}

function stripTagsAndComments(raw: string): string {
  return raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseUsdNumber(raw: string, label: string): number {
  const value = Number.parseFloat(raw);
  if (!Number.isFinite(value) || !validatePrice(value)) {
    throw new Error(`${label}: invalid USD price "${raw}"`);
  }
  return value;
}

export function resolveLiquidSlug(modelName: string): string {
  return (
    LIQUID_MODEL_SLUGS[modelName] ??
    `liquid-${modelName.trim().toLowerCase().replace(/[./\s]+/g, '-').replace(/[^a-z0-9-]+/g, '')}`
  );
}

export function parseLiquidPricingHtml(html: string): ScrapedPrice[] {
  const sections = [...html.matchAll(/<section[\s\S]*?<\/section>/gi)].map(match => match[0]);
  const pricingSection = sections.find(
    section =>
      /<h3[\s>]/i.test(section) &&
      /sr-only[^>]*>Input/i.test(section) &&
      /sr-only[^>]*>Output/i.test(section),
  );
  if (!pricingSection) {
    throw new Error('Liquid pricing HTML missing Hosted API pricing section');
  }

  const h3Matches = [...pricingSection.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>/gi)];
  if (h3Matches.length === 0) {
    throw new Error('Liquid Hosted API section contains no <h3> model headings');
  }

  const prices: ScrapedPrice[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < h3Matches.length; i++) {
    const match = h3Matches[i];
    const modelName = stripTagsAndComments(match[1]);
    if (!modelName) {
      throw new Error('Liquid Hosted API entry has empty <h3> model name');
    }

    const blockStart = (match.index ?? 0) + match[0].length;
    const blockEnd = i + 1 < h3Matches.length ? h3Matches[i + 1].index ?? pricingSection.length : pricingSection.length;
    const blockHtml = pricingSection.slice(blockStart, blockEnd);

    // Skip multimodal models that include separate Audio modality pricing rows.
    if (/>\s*Audio\s*<\/span>/i.test(blockHtml)) {
      continue;
    }

    // For VL models (e.g. LFM3-VL-2B) with Text + Image rows, inspect only up to the Image row.
    const imageRowIndex = blockHtml.search(/>\s*Image\s*<\/span>/i);
    const primaryHtml = imageRowIndex >= 0 ? blockHtml.slice(0, imageRowIndex) : blockHtml;
    const text = stripTagsAndComments(primaryHtml);

    const inputMatch = text.match(/\bInput\s+\$(\d+(?:\.\d+)?)\s*\/\s*MTok\b/i);
    const outputMatch = text.match(/\bOutput\s+\$(\d+(?:\.\d+)?)\s*\/\s*MTok\b/i);
    if (!inputMatch || !outputMatch) {
      throw new Error(
        `Liquid model "${modelName}": failed to parse Input/Output $/MTok from "${text.slice(0, 160)}"`,
      );
    }

    const inputPricePer1M = parseUsdNumber(inputMatch[1], `Liquid ${modelName} input`);
    const outputPricePer1M = parseUsdNumber(outputMatch[1], `Liquid ${modelName} output`);
    if (outputPricePer1M > 0 && outputPricePer1M < inputPricePer1M) {
      throw new Error(
        `Liquid ${modelName}: output ($${outputPricePer1M}) < input ($${inputPricePer1M})`,
      );
    }

    const cachedMatch = text.match(/\bcached\s+\$(\d+(?:\.\d+)?)\b/i);
    let cachedInputPricePer1M: number | undefined;
    if (cachedMatch) {
      const cached = parseUsdNumber(cachedMatch[1], `Liquid ${modelName} cached input`);
      if (cached > inputPricePer1M) {
        throw new Error(
          `Liquid ${modelName}: cached input ($${cached}) > input ($${inputPricePer1M})`,
        );
      }
      cachedInputPricePer1M = cached;
    }

    const modelSlug = resolveLiquidSlug(modelName);
    if (seen.has(modelSlug)) {
      throw new Error(`Liquid: duplicate model slug "${modelSlug}"`);
    }
    seen.add(modelSlug);

    prices.push({
      modelName,
      modelSlug,
      inputPricePer1M,
      outputPricePer1M,
      ...(cachedInputPricePer1M !== undefined ? { cachedInputPricePer1M } : {}),
      isAvailable: true,
      currency: 'USD',
    });
  }

  if (prices.length === 0) {
    throw new Error('No Hosted API model prices extracted from Liquid pricing page');
  }

  return prices;
}

export async function scrapeLiquidDynamic(
  options: LiquidFetchOptions = {},
): Promise<ScraperResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(LIQUID_PRICING_URL, {
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
        'User-Agent': 'aiplans.dev pricing scraper (+https://aiplans.dev)',
      },
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    const prices = parseLiquidPricingHtml(await response.text());
    return {
      source: LIQUID_SOURCE,
      success: true,
      prices,
    };
  } catch (error) {
    return {
      source: LIQUID_SOURCE,
      success: false,
      prices: [],
      errors: [error instanceof Error ? error.message : String(error)],
    };
  }
}

if (require.main === module) {
  void runScraperCli(
    () => scrapeLiquidDynamic(),
    result => console.log(JSON.stringify(result, null, 2)),
  );
}
