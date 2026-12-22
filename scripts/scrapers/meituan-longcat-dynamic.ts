/**
 * Meituan LongCat-2.5 CNY pricing scraper.
 *
 * Source: GET https://longcat.chat/platform/docs/zh/pricing/longcat-2.5
 * Server-rendered HTML containing two tables: one CNY table (`¥`) and one USD
 * table (`$`). Only the CNY table is extracted (currency: CNY).
 *
 * NO FALLBACK DATA — fails closed when the CNY table, headers, or rows break.
 */

import type { ScrapedPrice, ScraperResult } from '../utils/validator';
import { validatePrice } from '../utils/validator';
import { runScraperCli } from './lib/cli-exit';

export const MEITUAN_LONGCAT_PRICING_URL =
  'https://longcat.chat/platform/docs/zh/pricing/longcat-2.5';
export const MEITUAN_LONGCAT_SOURCE = 'Meituan LongCat';
export const MEITUAN_LONGCAT_MODEL_SLUG = 'meituan-longcat-2-5';

export interface MeituanLongCatFetchOptions {
  fetchImpl?: typeof fetch;
}

function stripTags(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseCnyPrice(raw: string, label: string): number {
  const match = raw.trim().match(/^¥\s*(\d+(?:\.\d+)?)$/);
  if (!match) {
    throw new Error(`${label}: expected CNY price (¥<number>), got "${raw}"`);
  }
  const value = Number.parseFloat(match[1]);
  if (!Number.isFinite(value) || !validatePrice(value)) {
    throw new Error(`${label}: price ¥${value} out of valid range`);
  }
  return value;
}

export function parseMeituanLongCatHtml(html: string): ScrapedPrice[] {
  const tableMatches = [...html.matchAll(/<table[\s\S]*?<\/table>/gi)];
  if (tableMatches.length === 0) {
    throw new Error('Meituan LongCat pricing HTML contains no <table> elements');
  }

  let parsedCny: ScrapedPrice | null = null;

  for (const tableMatch of tableMatches) {
    const rows = [...tableMatch[0].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(row =>
      [...row[1].matchAll(/<(th|td)[^>]*>([\s\S]*?)<\/\1>/gi)].map(cell => stripTags(cell[2])),
    );
    if (rows.length < 4) continue;

    const [header0, header1] = rows[0];
    if (!header0 || !header1) continue;
    if (!header0.includes('计费项') || !/百万\s*Tokens/i.test(header1)) continue;

    const dataRows = rows.slice(1);
    const hasCny = dataRows.some(cells => (cells[1] ?? '').includes('¥'));
    if (!hasCny) continue;

    if (parsedCny) {
      throw new Error('Meituan LongCat pricing HTML has multiple CNY pricing tables');
    }

    let inputPricePer1M: number | undefined;
    let cachedInputPricePer1M: number | undefined;
    let outputPricePer1M: number | undefined;

    for (const cells of dataRows) {
      if (cells.length < 2) {
        throw new Error(`Meituan LongCat CNY table has malformed row: [${cells.join(' | ')}]`);
      }
      const item = cells[0];
      const priceText = cells[1];
      if (item === '输入（未命中缓存）') {
        inputPricePer1M = parseCnyPrice(priceText, 'LongCat-2.5 input');
      } else if (item === '输入（命中缓存）') {
        cachedInputPricePer1M = parseCnyPrice(priceText, 'LongCat-2.5 cached input');
      } else if (item === '输出') {
        outputPricePer1M = parseCnyPrice(priceText, 'LongCat-2.5 output');
      } else {
        throw new Error(`Meituan LongCat CNY table has unexpected billing item "${item}"`);
      }
    }

    if (
      inputPricePer1M === undefined ||
      cachedInputPricePer1M === undefined ||
      outputPricePer1M === undefined
    ) {
      throw new Error(
        'Meituan LongCat CNY table missing required rows (输入（未命中缓存）/ 输入（命中缓存）/ 输出)',
      );
    }
    if (cachedInputPricePer1M > inputPricePer1M) {
      throw new Error(
        `Meituan LongCat cached input (¥${cachedInputPricePer1M}) > input (¥${inputPricePer1M})`,
      );
    }
    if (outputPricePer1M < inputPricePer1M) {
      throw new Error(`Meituan LongCat output (¥${outputPricePer1M}) < input (¥${inputPricePer1M})`);
    }

    parsedCny = {
      modelName: 'LongCat-2.5',
      modelSlug: MEITUAN_LONGCAT_MODEL_SLUG,
      inputPricePer1M,
      outputPricePer1M,
      cachedInputPricePer1M,
      isAvailable: true,
      currency: 'CNY',
    };
  }

  if (!parsedCny) {
    throw new Error('No CNY pricing table found in Meituan LongCat pricing page');
  }

  return [parsedCny];
}

export async function scrapeMeituanLongCatDynamic(
  options: MeituanLongCatFetchOptions = {},
): Promise<ScraperResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(MEITUAN_LONGCAT_PRICING_URL, {
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'zh-CN,zh;q=0.9',
        'User-Agent': 'aiplans.dev pricing scraper (+https://aiplans.dev)',
      },
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    const prices = parseMeituanLongCatHtml(await response.text());
    return {
      source: MEITUAN_LONGCAT_SOURCE,
      success: true,
      prices,
    };
  } catch (error) {
    return {
      source: MEITUAN_LONGCAT_SOURCE,
      success: false,
      prices: [],
      errors: [error instanceof Error ? error.message : String(error)],
    };
  }
}

if (require.main === module) {
  void runScraperCli(
    () => scrapeMeituanLongCatDynamic(),
    result => console.log(JSON.stringify(result, null, 2)),
  );
}
