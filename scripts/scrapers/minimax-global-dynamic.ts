/**
 * MiniMax Global (platform.minimax.io) LLM pay-as-you-go pricing scraper.
 *
 * Source: GET https://platform.minimax.io/docs/guides/pricing-paygo.md
 * Extracts only the `## LLM` -> `### Official Models` Markdown table and skips
 * partner-hosted `US Hosting (by partners)` rows, `### Third-Party Models`,
 * and `Legacy Models` accordion tables.
 *
 * NO FALLBACK DATA — fails closed when section/table headers or rates break.
 */

import type { ScrapedPrice, ScraperResult } from '../utils/validator';
import { validatePrice } from '../utils/validator';
import { runScraperCli } from './lib/cli-exit';

export const MINIMAX_GLOBAL_PRICING_URL = 'https://platform.minimax.io/docs/guides/pricing-paygo.md';
export const MINIMAX_GLOBAL_SOURCE = 'Minimax Global';

export const MINIMAX_GLOBAL_MODEL_SLUGS: Record<string, string> = {
  'MiniMax-M3.1-Flash': 'minimax-m3.1-flash',
  'MiniMax-M4': 'minimax-minimax-m4',
  'MiniMax-M4-Highspeed': 'minimax-m4-highspeed',
};

export interface MinimaxGlobalFetchOptions {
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
  const cleaned = raw.replace(/\*\*/g, '').replace(/\\\$/g, '$').trim();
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

export function resolveMinimaxGlobalSlug(modelName: string): string {
  return (
    MINIMAX_GLOBAL_MODEL_SLUGS[modelName] ??
    modelName.trim().toLowerCase().replace(/\//g, '-')
  );
}

export function parseMinimaxGlobalMarkdown(markdown: string): ScrapedPrice[] {
  const llmMatch = markdown.match(/^##\s+LLM\s*$/m);
  if (!llmMatch || llmMatch.index === undefined) {
    throw new Error('MiniMax Global pricing document missing "## LLM" section');
  }
  const afterLlm = markdown.slice(llmMatch.index + llmMatch[0].length);
  const nextH2 = afterLlm.match(/\n##\s+/);
  const llmSection = nextH2 ? afterLlm.slice(0, nextH2.index) : afterLlm;

  const officialMatch = llmSection.match(/^###\s+Official Models\s*$/m);
  if (!officialMatch || officialMatch.index === undefined) {
    throw new Error('MiniMax Global LLM section missing "### Official Models" subsection');
  }
  const afterOfficial = llmSection.slice(officialMatch.index + officialMatch[0].length);
  const nextSub = afterOfficial.match(/\n(?:###\s+|>\s*\[accordion\])/);
  const officialSection = nextSub ? afterOfficial.slice(0, nextSub.index) : afterOfficial;

  const tableLines = officialSection
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.startsWith('|'));

  if (tableLines.length < 3) {
    throw new Error('MiniMax Global Official Models section missing pricing table');
  }

  const headers = splitMarkdownRow(tableLines[0]).map(header =>
    header.replace(/\*\*/g, '').replace(/\\\$/g, '$').replace(/\s+/g, ' ').trim(),
  );
  if (
    headers.length < 4 ||
    !/^Model$/i.test(headers[0]) ||
    !/^Input\s*\$\s*\/\s*M\s*tokens$/i.test(headers[1]) ||
    !/^Output\s*\$\s*\/\s*M\s*tokens$/i.test(headers[2]) ||
    !/^Prompt caching Read\s*\$\s*\/\s*M\s*tokens$/i.test(headers[3])
  ) {
    throw new Error(`MiniMax Global Official Models headers changed: [${headers.join(' | ')}]`);
  }

  const separator = splitMarkdownRow(tableLines[1]);
  if (!isSeparatorRow(separator)) {
    throw new Error('MiniMax Global Official Models table missing markdown separator row');
  }

  const prices: ScrapedPrice[] = [];
  const seen = new Set<string>();

  for (const line of tableLines.slice(2)) {
    const cells = splitMarkdownRow(line);
    if (cells.length < 4) {
      throw new Error(`MiniMax Global row has ${cells.length} cells, expected at least 4: "${line}"`);
    }

    const rawModel = cells[0].replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
    if (!rawModel) {
      throw new Error('MiniMax Global Official Models row has empty model cell');
    }
    if (/US Hosting/i.test(rawModel)) continue;

    const inputPricePer1M = parseUsdPrice(cells[1], `${rawModel} input`);
    const outputPricePer1M = parseUsdPrice(cells[2], `${rawModel} output`);
    const cachedInputPricePer1M = parseUsdPrice(cells[3], `${rawModel} prompt caching read`);

    if (cachedInputPricePer1M > inputPricePer1M) {
      throw new Error(`${rawModel}: cached ($${cachedInputPricePer1M}) > input ($${inputPricePer1M})`);
    }
    if (outputPricePer1M > 0 && outputPricePer1M < inputPricePer1M) {
      throw new Error(`${rawModel}: output ($${outputPricePer1M}) < input ($${inputPricePer1M})`);
    }

    const modelSlug = resolveMinimaxGlobalSlug(rawModel);
    if (seen.has(modelSlug)) {
      throw new Error(`MiniMax Global: duplicate model slug "${modelSlug}"`);
    }
    seen.add(modelSlug);

    prices.push({
      modelName: rawModel,
      modelSlug,
      inputPricePer1M,
      outputPricePer1M,
      cachedInputPricePer1M,
      isAvailable: true,
      currency: 'USD',
    });
  }

  if (prices.length === 0) {
    throw new Error('No Official Models prices extracted from MiniMax Global pricing document');
  }

  return prices;
}

export async function scrapeMinimaxGlobalDynamic(
  options: MinimaxGlobalFetchOptions = {},
): Promise<ScraperResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(MINIMAX_GLOBAL_PRICING_URL, {
      headers: {
        Accept: 'text/markdown, text/plain;q=0.9',
        'User-Agent': 'aiplans.dev pricing scraper (+https://aiplans.dev)',
      },
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    const prices = parseMinimaxGlobalMarkdown(await response.text());
    return {
      source: MINIMAX_GLOBAL_SOURCE,
      success: true,
      prices,
    };
  } catch (error) {
    return {
      source: MINIMAX_GLOBAL_SOURCE,
      success: false,
      prices: [],
      errors: [error instanceof Error ? error.message : String(error)],
    };
  }
}

if (require.main === module) {
  void runScraperCli(
    () => scrapeMinimaxGlobalDynamic(),
    result => console.log(JSON.stringify(result, null, 2)),
  );
}
