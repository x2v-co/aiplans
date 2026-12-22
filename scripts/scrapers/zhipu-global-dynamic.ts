/**
 * Zhipu Global / Z.AI (docs.z.ai) token pricing scraper.
 *
 * Source: GET https://docs.z.ai/guides/overview/pricing.md
 * Extracts the `Latest Models` and `Text Models` USD per-1M-token tables
 * (including the collapsed `Other Pricing` -> `Text Models` table).
 * `Free` is parsed as 0; `-` is treated as no published cache price.
 *
 * NO FALLBACK DATA — fails closed when section structure, headers, or prices break.
 */

import type { ScrapedPrice, ScraperResult } from '../utils/validator';
import { validatePrice } from '../utils/validator';
import { runScraperCli } from './lib/cli-exit';

export const ZHIPU_GLOBAL_PRICING_URL = 'https://docs.z.ai/guides/overview/pricing.md';
export const ZHIPU_GLOBAL_SOURCE = 'Zhipu Global';

export const ZHIPU_GLOBAL_MODEL_SLUGS: Record<string, string> = {
  'GLM-5.3-FlashX': 'z-ai-glm-5-3-flashx',
  'GLM-5.3-FlashX-Legal': 'z-ai-glm-5-3-flashx-legal',
  'GLM-5.4': 'z-ai-glm-5-4',
  'GLM-5.1': 'z-ai-glm-5-1',
};

export interface ZhipuGlobalFetchOptions {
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

function parseZhipuPriceCell(raw: string, allowDash: boolean, label: string): number | undefined {
  const cleaned = raw.replace(/\*\*/g, '').replace(/\\\$/g, '$').trim();
  if (/^Free$/i.test(cleaned)) return 0;
  if (allowDash && (cleaned === '-' || cleaned === '—' || cleaned === '\\')) {
    return undefined;
  }
  const match = cleaned.match(/^\$\s*(\d+(?:\.\d+)?)$/);
  if (!match) {
    throw new Error(`${label}: expected USD price or Free${allowDash ? '/-' : ''}, got "${raw}"`);
  }
  const value = Number.parseFloat(match[1]);
  if (!Number.isFinite(value) || !validatePrice(value)) {
    throw new Error(`${label}: price $${value} out of valid range`);
  }
  return value;
}

export function resolveZhipuGlobalSlug(modelName: string): string {
  return (
    ZHIPU_GLOBAL_MODEL_SLUGS[modelName] ??
    modelName.trim().toLowerCase().replace(/\//g, '-')
  );
}

export function parseZhipuGlobalMarkdown(markdown: string): ScrapedPrice[] {
  const lines = markdown.split('\n').map(line => line.replace(/^\s*>\s?/, '').trim());

  const targetSections = new Set(['Latest Models', 'Text Models']);
  const foundSections = new Set<string>();
  const prices: ScrapedPrice[] = [];
  const seenSlugs = new Set<string>();

  let currentSection: string | null = null;
  let tableLines: string[] = [];

  const flushTable = () => {
    if (!currentSection || tableLines.length === 0) {
      tableLines = [];
      return;
    }
    if (tableLines.length < 3) {
      throw new Error(`Zhipu Global "${currentSection}" table has fewer than 3 lines`);
    }

    const headers = splitMarkdownRow(tableLines[0]).map(h => h.replace(/\s+/g, ' ').trim());
    const expected = ['Model', 'Input', 'Cached Input', 'Cached Input Storage', 'Output'];
    if (
      headers.length !== expected.length ||
      expected.some((name, idx) => headers[idx].toLowerCase() !== name.toLowerCase())
    ) {
      throw new Error(
        `Zhipu Global "${currentSection}" table headers changed: [${headers.join(' | ')}]`,
      );
    }
    if (!isSeparatorRow(splitMarkdownRow(tableLines[1]))) {
      throw new Error(`Zhipu Global "${currentSection}" table missing separator row`);
    }

    foundSections.add(currentSection);

    for (const rowLine of tableLines.slice(2)) {
      const cells = splitMarkdownRow(rowLine);
      if (cells.length !== 5) {
        throw new Error(
          `Zhipu Global "${currentSection}" row has ${cells.length} cells, expected 5: "${rowLine}"`,
        );
      }
      const modelName = cells[0].replace(/\*\*/g, '').replace(/`/g, '').trim();
      if (!modelName) {
        throw new Error(`Zhipu Global "${currentSection}" row has empty model name`);
      }

      const inputPricePer1M = parseZhipuPriceCell(cells[1], false, `${modelName} input`)!;
      const cachedInputPricePer1M = parseZhipuPriceCell(
        cells[2],
        true,
        `${modelName} cached input`,
      );
      const outputPricePer1M = parseZhipuPriceCell(cells[4], false, `${modelName} output`)!;

      if (cachedInputPricePer1M !== undefined && cachedInputPricePer1M > inputPricePer1M) {
        throw new Error(
          `${modelName}: cached input ($${cachedInputPricePer1M}) > input ($${inputPricePer1M})`,
        );
      }
      if (outputPricePer1M > 0 && outputPricePer1M < inputPricePer1M) {
        throw new Error(`${modelName}: output ($${outputPricePer1M}) < input ($${inputPricePer1M})`);
      }

      const modelSlug = resolveZhipuGlobalSlug(modelName);
      if (seenSlugs.has(modelSlug)) continue;
      seenSlugs.add(modelSlug);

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

    tableLines = [];
  };

  for (const line of lines) {
    const headingMatch = line.match(/^#{2,3}\s+(.+)$/);
    if (headingMatch) {
      flushTable();
      const heading = headingMatch[1].trim();
      currentSection = targetSections.has(heading) ? heading : null;
      continue;
    }

    if (!currentSection) continue;

    if (line.startsWith('|')) {
      tableLines.push(line);
    } else if (tableLines.length > 0) {
      flushTable();
    }
  }
  flushTable();

  for (const required of targetSections) {
    if (!foundSections.has(required)) {
      throw new Error(`Zhipu Global pricing document missing "${required}" table`);
    }
  }
  if (prices.length === 0) {
    throw new Error('No token prices extracted from Zhipu Global pricing document');
  }

  return prices;
}

export async function scrapeZhipuGlobalDynamic(
  options: ZhipuGlobalFetchOptions = {},
): Promise<ScraperResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(ZHIPU_GLOBAL_PRICING_URL, {
      headers: {
        Accept: 'text/markdown, text/plain;q=0.9',
        'User-Agent': 'aiplans.dev pricing scraper (+https://aiplans.dev)',
      },
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    const prices = parseZhipuGlobalMarkdown(await response.text());
    return {
      source: ZHIPU_GLOBAL_SOURCE,
      success: true,
      prices,
    };
  } catch (error) {
    return {
      source: ZHIPU_GLOBAL_SOURCE,
      success: false,
      prices: [],
      errors: [error instanceof Error ? error.message : String(error)],
    };
  }
}

if (require.main === module) {
  void runScraperCli(
    () => scrapeZhipuGlobalDynamic(),
    result => console.log(JSON.stringify(result, null, 2)),
  );
}
