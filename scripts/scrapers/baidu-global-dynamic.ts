/**
 * Baidu Qianfan International (baidu-global) USD online inference pricing scraper.
 *
 * Source: GET https://intl.cloud.baidu.com/en/doc/qianfan/s/Jm8r1826a-intl-en
 * Server-rendered HTML with 3 <table> elements whose rows are grouped via
 * rowspan across columns:
 *   Model Name | Version Name | Service Content | Sub-item | Online Inference | Unit
 *
 * Tiered models whose Sub-item labels carry context brackets (e.g. ERNIE 5.1
 * `Input (Input<=32k)` / `Output (32k<Input<=128k)`) are skipped rather than
 * collapsing multiple tiers into a single flat headline rate.
 * Models repeated across tables are deduplicated and verified for identical
 * prices; any discrepancy fails closed.
 *
 * NO FALLBACK DATA — fails closed when headers, units, or prices break.
 */

import type { ScrapedPrice, ScraperResult } from '../utils/validator';
import { validatePrice } from '../utils/validator';
import { runScraperCli } from './lib/cli-exit';

export const BAIDU_GLOBAL_PRICING_URL =
  'https://intl.cloud.baidu.com/en/doc/qianfan/s/Jm8r1826a-intl-en';
export const BAIDU_GLOBAL_SOURCE = 'Baidu Global';

export const BAIDU_GLOBAL_MODEL_SLUGS: Record<string, string> = {
  'ERNIE-5.5-Flash-Preview': 'baidu-ernie-5-5-flash-preview',
  'ERNIE-Light-DT-1.0': 'baidu-ernie-light-dt-1-0-intl',
};

export interface BaiduGlobalFetchOptions {
  fetchImpl?: typeof fetch;
}

interface RawCell {
  text: string;
  rowspan: number;
}

interface ExpandedRow {
  modelName: string;
  versionName: string;
  serviceContent: string;
  subItem: string;
  priceText: string;
  unit: string;
}

interface ModelAccum {
  modelName: string;
  versionName: string;
  tiered: boolean;
  input?: number;
  cachedInput?: number;
  output?: number;
}

function decodeHtml(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function parsePriceNumber(raw: string, label: string): number {
  const cleaned = raw.trim();
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) {
    throw new Error(`${label}: expected numeric USD rate, got "${raw}"`);
  }
  const value = Number.parseFloat(cleaned);
  if (!Number.isFinite(value) || !validatePrice(value)) {
    throw new Error(`${label}: price $${value} out of valid range`);
  }
  return value;
}

export function resolveBaiduGlobalSlug(versionName: string): string {
  return (
    BAIDU_GLOBAL_MODEL_SLUGS[versionName] ??
    versionName.trim().toLowerCase().replace(/[\s/]+/g, '-')
  );
}

function parseHtmlTable(tableHtml: string, tableIndex: number): ExpandedRow[] {
  const rowMatches = [...tableHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
  if (rowMatches.length < 2) {
    throw new Error(`Baidu Global table #${tableIndex} has fewer than 2 rows`);
  }

  const headerCells = [...rowMatches[0][1].matchAll(/<(th|td)[^>]*>([\s\S]*?)<\/\1>/gi)].map(
    match => decodeHtml(match[2]),
  );
  const expectedHeaders = [
    'Model Name',
    'Version Name',
    'Service Content',
    'Sub-item',
    'Online Inference',
    'Unit',
  ];
  if (
    headerCells.length !== expectedHeaders.length ||
    expectedHeaders.some((expected, idx) => headerCells[idx].toLowerCase() !== expected.toLowerCase())
  ) {
    throw new Error(
      `Baidu Global table #${tableIndex} headers changed: [${headerCells.join(' | ')}]`,
    );
  }

  const expanded: ExpandedRow[] = [];
  const activeSpans: Array<{ text: string; remaining: number } | null> = Array(6).fill(null);

  for (const rowMatch of rowMatches.slice(1)) {
    const rawCells: RawCell[] = [
      ...rowMatch[1].matchAll(/<(td|th)([^>]*)>([\s\S]*?)<\/\1>/gi),
    ].map(match => {
      const rs = match[2].match(/rowspan\s*=\s*["']?(\d+)/i);
      return {
        text: decodeHtml(match[3]),
        rowspan: rs ? Number.parseInt(rs[1], 10) : 1,
      };
    });

    const cols: string[] = [];
    let rawIdx = 0;
    for (let col = 0; col < 6; col++) {
      const span = activeSpans[col];
      if (span && span.remaining > 0) {
        cols.push(span.text);
        span.remaining -= 1;
        if (span.remaining === 0) activeSpans[col] = null;
      } else {
        const cell = rawCells[rawIdx++];
        if (!cell) {
          throw new Error(
            `Baidu Global table #${tableIndex} row missing column ${col} (${expectedHeaders[col]})`,
          );
        }
        cols.push(cell.text);
        if (cell.rowspan > 1) {
          activeSpans[col] = { text: cell.text, remaining: cell.rowspan - 1 };
        }
      }
    }

    expanded.push({
      modelName: cols[0],
      versionName: cols[1],
      serviceContent: cols[2],
      subItem: cols[3],
      priceText: cols[4],
      unit: cols[5],
    });
  }

  return expanded;
}

export function parseBaiduGlobalHtml(html: string): ScrapedPrice[] {
  const tableMatches = [...html.matchAll(/<table[\s\S]*?<\/table>/gi)];
  if (tableMatches.length === 0) {
    throw new Error('Baidu Global pricing HTML contains no <table> elements');
  }

  const deduped = new Map<
    string,
    { modelName: string; versionName: string; input: number; output: number; cachedInput?: number }
  >();

  for (let i = 0; i < tableMatches.length; i++) {
    const rows = parseHtmlTable(tableMatches[i][0], i);

    const tableModels = new Map<string, ModelAccum>();
    for (const row of rows) {
      if (row.unit !== '$/M tokens') {
        throw new Error(
          `Baidu Global table #${i} (${row.versionName}/${row.subItem}): unexpected unit "${row.unit}", expected "$/M tokens"`,
        );
      }

      const key = row.versionName || row.modelName;
      if (!key) {
        throw new Error(`Baidu Global table #${i} row has empty model/version name`);
      }

      let accum = tableModels.get(key);
      if (!accum) {
        accum = { modelName: row.modelName, versionName: row.versionName, tiered: false };
        tableModels.set(key, accum);
      }

      // Tiered context-window rows (e.g. ERNIE 5.1 "Input (Input<=32k)") are skipped.
      if (/[<>()]/.test(row.subItem)) {
        accum.tiered = true;
        continue;
      }

      const price = parsePriceNumber(row.priceText, `Baidu Global ${key}/${row.subItem}`);
      if (/^Input$/i.test(row.subItem)) {
        accum.input = price;
      } else if (/^Cache Hit$/i.test(row.subItem)) {
        accum.cachedInput = price;
      } else if (/^Output$/i.test(row.subItem)) {
        accum.output = price;
      } else {
        throw new Error(`Baidu Global table #${i} (${key}): unexpected Sub-item "${row.subItem}"`);
      }
    }

    for (const [key, accum] of tableModels) {
      if (accum.tiered) continue;
      if (accum.input === undefined || accum.output === undefined) {
        throw new Error(`Baidu Global table #${i} (${key}): missing Input or Output row`);
      }
      if (accum.cachedInput !== undefined && accum.cachedInput > accum.input) {
        throw new Error(
          `Baidu Global ${key}: cached input ($${accum.cachedInput}) > input ($${accum.input})`,
        );
      }
      if (accum.output > 0 && accum.output < accum.input) {
        throw new Error(`Baidu Global ${key}: output ($${accum.output}) < input ($${accum.input})`);
      }

      const existing = deduped.get(key);
      if (existing) {
        if (
          existing.input !== accum.input ||
          existing.output !== accum.output ||
          existing.cachedInput !== accum.cachedInput
        ) {
          throw new Error(
            `Baidu Global inconsistent duplicate prices for ${key}: ` +
              `(${existing.input}/${existing.output}/${existing.cachedInput ?? 'none'}) vs ` +
              `(${accum.input}/${accum.output}/${accum.cachedInput ?? 'none'})`,
          );
        }
      } else {
        deduped.set(key, {
          modelName: accum.modelName,
          versionName: accum.versionName,
          input: accum.input,
          output: accum.output,
          cachedInput: accum.cachedInput,
        });
      }
    }
  }

  const prices: ScrapedPrice[] = [];
  for (const entry of deduped.values()) {
    prices.push({
      modelName: entry.versionName,
      modelSlug: resolveBaiduGlobalSlug(entry.versionName),
      inputPricePer1M: entry.input,
      outputPricePer1M: entry.output,
      ...(entry.cachedInput !== undefined ? { cachedInputPricePer1M: entry.cachedInput } : {}),
      isAvailable: true,
      currency: 'USD',
    });
  }

  if (prices.length === 0) {
    throw new Error('No flat-rate models parsed from Baidu Global pricing tables');
  }

  return prices;
}

export async function scrapeBaiduGlobalDynamic(
  options: BaiduGlobalFetchOptions = {},
): Promise<ScraperResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(BAIDU_GLOBAL_PRICING_URL, {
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
    const prices = parseBaiduGlobalHtml(await response.text());
    return {
      source: BAIDU_GLOBAL_SOURCE,
      success: true,
      prices,
    };
  } catch (error) {
    return {
      source: BAIDU_GLOBAL_SOURCE,
      success: false,
      prices: [],
      errors: [error instanceof Error ? error.message : String(error)],
    };
  }
}

if (require.main === module) {
  void runScraperCli(
    () => scrapeBaiduGlobalDynamic(),
    result => console.log(JSON.stringify(result, null, 2)),
  );
}
