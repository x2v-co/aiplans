/**
 * Perplexity Decisions API pricing scraper.
 *
 * Source: GET https://docs.perplexity.ai/docs/getting-started/pricing.md
 * Extracts the `## Decisions API Pricing` table. Decisions models are billed
 * on input tokens only (`Output tokens` = `Free`, recorded as 0).
 *
 * NO FALLBACK DATA — fails closed when the section, headers, or prices break.
 */

import type { ScrapedPrice, ScraperResult } from '../utils/validator';
import { validatePrice } from '../utils/validator';
import { runScraperCli } from './lib/cli-exit';

export const PERPLEXITY_PRICING_URL = 'https://docs.perplexity.ai/docs/getting-started/pricing.md';
export const PERPLEXITY_SOURCE = 'Perplexity';

export const PERPLEXITY_MODEL_SLUGS: Record<string, string> = {
  'pplx-decider-v1.3': 'perplexity-pplx-decider-v1-3',
  'pplx-decider-flash-v1.3': 'perplexity-pplx-decider-flash-v1-3',
  'pplx-decider-v1.2': 'perplexity-pplx-decider-v1-2',
  'pplx-decider-flash-v1.2': 'perplexity-pplx-decider-flash-v1-2',
};

export interface PerplexityFetchOptions {
  fetchImpl?: typeof fetch;
}

function splitMarkdownRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map(cell => cell.trim());
}

function isSeparatorRow(cells: string[]): boolean {
  return cells.length > 0 && cells.every(cell => /^:?-{1,}:?$/.test(cell));
}

function parseUsdPrice(raw: string, label: string): number {
  const cleaned = raw.replace(/\\\$/g, '$').replace(/\*\*/g, '').trim();
  const match = cleaned.match(/^\$\s*(\d+(?:\.\d+)?)$/);
  if (!match) {
    throw new Error(`${label}: expected USD price, got "${raw}"`);
  }
  const value = Number.parseFloat(match[1]);
  if (!Number.isFinite(value) || !validatePrice(value)) {
    throw new Error(`${label}: price $${value} out of valid range`);
  }
  return value;
}

export function resolvePerplexitySlug(modelId: string): string {
  return (
    PERPLEXITY_MODEL_SLUGS[modelId] ??
    `perplexity-${modelId.trim().toLowerCase().replace(/[./]+/g, '-').replace(/[^a-z0-9-]+/g, '')}`
  );
}

export function parsePerplexityDecisionsMarkdown(markdown: string): ScrapedPrice[] {
  const sectionMatch = markdown.match(/^##\s+Decisions API Pricing\s*$/m);
  if (!sectionMatch || sectionMatch.index === undefined) {
    throw new Error('Perplexity pricing document missing "## Decisions API Pricing" section');
  }
  const afterHeading = markdown.slice(sectionMatch.index + sectionMatch[0].length);
  const nextHeading = afterHeading.match(/\n#{2,3}\s+/);
  const section = nextHeading ? afterHeading.slice(0, nextHeading.index) : afterHeading;

  const tableLines = section
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.startsWith('|'));

  if (tableLines.length < 3) {
    throw new Error('Perplexity Decisions API Pricing section missing markdown table');
  }

  const headers = splitMarkdownRow(tableLines[0]).map(header =>
    header.replace(/\\\$/g, '$').replace(/\s+/g, ' ').trim(),
  );
  if (
    headers.length < 3 ||
    !/^Model$/i.test(headers[0]) ||
    !/^Price\s*\(\$\/1M input tokens\)$/i.test(headers[1]) ||
    !/^Output tokens$/i.test(headers[2])
  ) {
    throw new Error(`Perplexity Decisions API table headers changed: [${headers.join(' | ')}]`);
  }
  if (!isSeparatorRow(splitMarkdownRow(tableLines[1]))) {
    throw new Error('Perplexity Decisions API table missing separator row');
  }

  const prices: ScrapedPrice[] = [];
  const seen = new Set<string>();

  for (const line of tableLines.slice(2)) {
    const cells = splitMarkdownRow(line);
    if (cells.length < 3) {
      throw new Error(`Perplexity Decisions row has ${cells.length} cells: "${line}"`);
    }
    const modelId = cells[0].replace(/`/g, '').replace(/\*\*/g, '').trim();
    if (!modelId) {
      throw new Error('Perplexity Decisions row has empty model ID');
    }

    const inputPricePer1M = parseUsdPrice(cells[1], `${modelId} input`);
    const outputCell = cells[2].trim();
    const outputPricePer1M = /^Free$/i.test(outputCell)
      ? 0
      : parseUsdPrice(outputCell, `${modelId} output`);

    const modelSlug = resolvePerplexitySlug(modelId);
    if (seen.has(modelSlug)) {
      throw new Error(`Perplexity Decisions: duplicate model slug "${modelSlug}"`);
    }
    seen.add(modelSlug);

    prices.push({
      modelName: modelId,
      modelSlug,
      inputPricePer1M,
      outputPricePer1M,
      isAvailable: true,
      currency: 'USD',
    });
  }

  if (prices.length === 0) {
    throw new Error('No models extracted from Perplexity Decisions API Pricing table');
  }

  return prices;
}

export async function scrapePerplexityDynamic(
  options: PerplexityFetchOptions = {},
): Promise<ScraperResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(PERPLEXITY_PRICING_URL, {
      headers: {
        Accept: 'text/markdown, text/plain;q=0.9',
        'User-Agent': 'aiplans.dev pricing scraper (+https://aiplans.dev)',
      },
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    const prices = parsePerplexityDecisionsMarkdown(await response.text());
    return {
      source: PERPLEXITY_SOURCE,
      success: true,
      prices,
    };
  } catch (error) {
    return {
      source: PERPLEXITY_SOURCE,
      success: false,
      prices: [],
      errors: [error instanceof Error ? error.message : String(error)],
    };
  }
}

if (require.main === module) {
  void runScraperCli(
    () => scrapePerplexityDynamic(),
    result => console.log(JSON.stringify(result, null, 2)),
  );
}
