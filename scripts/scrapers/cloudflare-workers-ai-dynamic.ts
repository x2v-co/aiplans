/**
 * Cloudflare Workers AI pricing scraper (Embeddings & Other per-M-token models).
 *
 * Source: GET https://developers.cloudflare.com/workers-ai/platform/pricing/index.md
 * Parses the `## Embeddings model pricing` and `## Other model pricing` tables,
 * keeping rows priced per M input tokens (e.g. `$0.240 per M input tokens`).
 * Input-only models (embeddings, Clef, Clairic) record `outputPricePer1M = 0`.
 * Non-token rows (e.g. `$2.51 per M images`) are skipped.
 *
 * NO FALLBACK DATA — fails closed when required sections or table headers break.
 */

import type { ScrapedPrice, ScraperResult } from '../utils/validator';
import { validatePrice } from '../utils/validator';
import { runScraperCli } from './lib/cli-exit';

export const CLOUDFLARE_WORKERS_AI_PRICING_URL =
  'https://developers.cloudflare.com/workers-ai/platform/pricing/index.md';
export const CLOUDFLARE_WORKERS_AI_SOURCE = 'Cloudflare Workers AI';

export const CLOUDFLARE_WORKERS_AI_MODEL_SLUGS: Record<string, string> = {
  '@cf/cloudflare/clef': 'cloudflare-clef',
  '@cf/cloudflare/clef-flash': 'cloudflare-clef-flash',
  '@cf/cloudflare/clef-omni': 'cloudflare-clef-omni',
  '@cf/cloudflare/clairic': 'cloudflare-clairic',
  '@cf/cloudflare/clairic-flash': 'cloudflare-clairic-flash',
  '@cf/cloudflare/clef-2': 'cloudflare-clef-2',
  '@cf/google/embeddinggemma-2': 'cloudflare-embeddinggemma-2',
};

export interface CloudflareWorkersAiFetchOptions {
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

export function resolveCloudflareWorkersAiSlug(modelId: string): string {
  const mapped = CLOUDFLARE_WORKERS_AI_MODEL_SLUGS[modelId];
  if (mapped) return mapped;
  const trimmed = modelId.trim().toLowerCase().replace(/^@cf\//, '');
  const parts = trimmed.split('/');
  const suffix = parts.length > 1 ? parts.slice(1).join('-') : trimmed;
  return `cloudflare-${suffix.replace(/[^a-z0-9.-]+/g, '-')}`;
}

function parseTokenPriceCell(
  cell: string,
  modelId: string,
): { input: number; output: number } | null {
  const normalized = cell.replace(/\\\$/g, '$').replace(/<br\s*\/?>/gi, '\n');
  const inputMatch = normalized.match(/\$\s*(\d+(?:\.\d+)?)\s*per\s+M\s+input\s+tokens/i);
  if (!inputMatch) {
    // Non-token billing (e.g. "$2.51 per M images") — skip safely.
    if (/per\s+M\s+images/i.test(normalized)) return null;
    throw new Error(`Cloudflare Workers AI ${modelId}: unrecognized price cell "${cell}"`);
  }

  const input = Number.parseFloat(inputMatch[1]);
  if (!Number.isFinite(input) || !validatePrice(input)) {
    throw new Error(`Cloudflare Workers AI ${modelId}: invalid input price ${input}`);
  }

  const outputMatch = normalized.match(/\$\s*(\d+(?:\.\d+)?)\s*per\s+M\s+output\s+tokens/i);
  const output = outputMatch ? Number.parseFloat(outputMatch[1]) : 0;
  if (!Number.isFinite(output) || !validatePrice(output)) {
    throw new Error(`Cloudflare Workers AI ${modelId}: invalid output price ${output}`);
  }
  if (output > 0 && output < input) {
    throw new Error(`Cloudflare Workers AI ${modelId}: output ($${output}) < input ($${input})`);
  }

  return { input, output };
}

function extractSectionTableLines(markdown: string, headingTitle: string): string[] {
  const pattern = new RegExp(`^##\\s+${headingTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'm');
  const match = markdown.match(pattern);
  if (!match || match.index === undefined) {
    throw new Error(`Cloudflare Workers AI pricing document missing "## ${headingTitle}" section`);
  }
  const after = markdown.slice(match.index + match[0].length);
  const nextH2 = after.match(/\n##\s+/);
  const section = nextH2 ? after.slice(0, nextH2.index) : after;

  const lines = section
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.startsWith('|'));

  if (lines.length < 3) {
    throw new Error(`Cloudflare Workers AI "${headingTitle}" section missing pricing table`);
  }
  return lines;
}

export function parseCloudflareWorkersAiMarkdown(markdown: string): ScrapedPrice[] {
  const requiredSections = ['Embeddings model pricing', 'Other model pricing'];
  const prices: ScrapedPrice[] = [];
  const seen = new Set<string>();

  for (const sectionTitle of requiredSections) {
    const tableLines = extractSectionTableLines(markdown, sectionTitle);
    const headers = splitMarkdownRow(tableLines[0]).map(h => h.replace(/\s+/g, ' ').trim());
    if (
      headers.length < 2 ||
      !/^Model$/i.test(headers[0]) ||
      !/^Price in Tokens$/i.test(headers[1])
    ) {
      throw new Error(
        `Cloudflare Workers AI "${sectionTitle}" headers changed: [${headers.join(' | ')}]`,
      );
    }
    if (!isSeparatorRow(splitMarkdownRow(tableLines[1]))) {
      throw new Error(`Cloudflare Workers AI "${sectionTitle}" table missing separator row`);
    }

    for (const line of tableLines.slice(2)) {
      const cells = splitMarkdownRow(line);
      if (cells.length < 2) {
        throw new Error(`Cloudflare Workers AI "${sectionTitle}" malformed row: "${line}"`);
      }
      const modelId = cells[0].replace(/`/g, '').trim();
      if (!modelId) {
        throw new Error(`Cloudflare Workers AI "${sectionTitle}" row has empty model ID`);
      }

      const parsed = parseTokenPriceCell(cells[1], modelId);
      if (!parsed) continue;

      const modelSlug = resolveCloudflareWorkersAiSlug(modelId);
      if (seen.has(modelSlug)) {
        throw new Error(`Cloudflare Workers AI: duplicate model slug "${modelSlug}"`);
      }
      seen.add(modelSlug);

      prices.push({
        modelName: modelId,
        modelSlug,
        inputPricePer1M: parsed.input,
        outputPricePer1M: parsed.output,
        isAvailable: true,
        currency: 'USD',
      });
    }
  }

  if (prices.length === 0) {
    throw new Error('No token-priced models found in Cloudflare Workers AI pricing tables');
  }

  return prices;
}

export async function scrapeCloudflareWorkersAiDynamic(
  options: CloudflareWorkersAiFetchOptions = {},
): Promise<ScraperResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(CLOUDFLARE_WORKERS_AI_PRICING_URL, {
      headers: {
        Accept: 'text/markdown, text/plain;q=0.9',
        'User-Agent': 'aiplans.dev pricing scraper (+https://aiplans.dev)',
      },
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    const prices = parseCloudflareWorkersAiMarkdown(await response.text());
    return {
      source: CLOUDFLARE_WORKERS_AI_SOURCE,
      success: true,
      prices,
    };
  } catch (error) {
    return {
      source: CLOUDFLARE_WORKERS_AI_SOURCE,
      success: false,
      prices: [],
      errors: [error instanceof Error ? error.message : String(error)],
    };
  }
}

if (require.main === module) {
  void runScraperCli(
    () => scrapeCloudflareWorkersAiDynamic(),
    result => console.log(JSON.stringify(result, null, 2)),
  );
}
