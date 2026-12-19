/**
 * Xiaomi MiMo API pay-as-you-go pricing scraper (China CNY + Global USD).
 *
 * Source: GET https://mimo.mi.com/docs/zh-CN/price/pay-as-you-go.md
 * The document contains embedded HTML <table> elements with rowspan cells for
 * both 「模型国内定价」(CNY) and 「模型海外定价」(USD).
 *
 * Only the 「语言模型」 table in each region is parsed (ASR/TTS/search plugins
 * are skipped). 「实时推理」 rows provide the headline prices and `realtime`
 * variant; 「批量推理」 rows provide the `batch` variant matching existing DB
 * variant keys.
 *
 * NO FALLBACK DATA — fails closed when section headings, headers, currency
 * symbols, or prices change.
 */

import type { CurrencyCode, ScrapedPrice, ScrapedPriceVariant, ScraperResult } from '../utils/validator';
import { validatePrice } from '../utils/validator';
import { runScraperCli } from './lib/cli-exit';

export const XIAOMI_MIMO_PRICING_URL = 'https://mimo.mi.com/docs/zh-CN/price/pay-as-you-go.md';
export const XIAOMI_MIMO_CHINA_SOURCE = 'Xiaomi MiMo China';
export const XIAOMI_MIMO_GLOBAL_SOURCE = 'Xiaomi MiMo Global';

export type MiMoRegion = 'china' | 'global';

export const XIAOMI_MIMO_MODEL_SLUGS: Record<string, string> = {
  'mimo-v2.6-pro': 'xiaomi-mimo-v2-6-pro',
  'mimo-v2.6-flash': 'xiaomi-mimo-v2-6-flash',
  'mimo-v2.6-pro-ultraspeed': 'xiaomi-mimo-v2-6-pro-ultraspeed',
};

export interface MiMoFetchOptions {
  fetchImpl?: typeof fetch;
}

interface ParsedRow {
  mode: 'realtime' | 'batch';
  modelId: string;
  cachedInput: number;
  input: number;
  output: number;
}

const REGION_CONFIG: Record<MiMoRegion, {
  heading: string;
  currency: CurrencyCode;
  symbol: string;
  source: string;
}> = {
  china: {
    heading: '### 模型国内定价',
    currency: 'CNY',
    symbol: '¥',
    source: XIAOMI_MIMO_CHINA_SOURCE,
  },
  global: {
    heading: '### 模型海外定价',
    currency: 'USD',
    symbol: '$',
    source: XIAOMI_MIMO_GLOBAL_SOURCE,
  },
};

function stripHtmlAndMarkdown(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\*\*/g, '')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseMiMoPriceCell(raw: string, symbol: string, label: string): number {
  const text = stripHtmlAndMarkdown(raw);
  const escaped = symbol === '$' ? '\\$' : symbol;
  const match = text.match(new RegExp(`^${escaped}\\s*(\\d+(?:\\.\\d+)?)$`));
  if (!match) {
    throw new Error(`${label}: expected ${symbol}<number>, got "${text}"`);
  }
  const value = Number.parseFloat(match[1]);
  if (!Number.isFinite(value) || !validatePrice(value)) {
    throw new Error(`${label}: price ${value} out of valid range`);
  }
  return value;
}

export function resolveXiaomiMiMoSlug(modelId: string): string {
  return (
    XIAOMI_MIMO_MODEL_SLUGS[modelId] ??
    `xiaomi-${modelId.toLowerCase().replace(/[./]+/g, '-').replace(/[^a-z0-9-]+/g, '')}`
  );
}

function extractLanguageModelTable(markdown: string, region: MiMoRegion): string {
  const { heading } = REGION_CONFIG[region];
  const headingIndex = markdown.indexOf(heading);
  if (headingIndex < 0) {
    throw new Error(`Xiaomi MiMo pricing document missing section heading "${heading}"`);
  }

  const afterHeading = markdown.slice(headingIndex + heading.length);
  const nextSectionMatch = afterHeading.match(/\n###\s+/);
  const section = nextSectionMatch ? afterHeading.slice(0, nextSectionMatch.index) : afterHeading;

  const langMarkerIndex = section.indexOf('语言模型');
  if (langMarkerIndex < 0) {
    throw new Error(`Xiaomi MiMo ${region} section missing "语言模型" subsection`);
  }

  const afterLang = section.slice(langMarkerIndex);
  const tableMatch = afterLang.match(/<table[\s\S]*?<\/table>/i);
  if (!tableMatch) {
    throw new Error(`Xiaomi MiMo ${region} 语言模型 section missing HTML <table>`);
  }
  return tableMatch[0];
}

function parseTableRows(tableHtml: string, region: MiMoRegion): ParsedRow[] {
  const { symbol } = REGION_CONFIG[region];

  const theadMatch = tableHtml.match(/<thead[\s\S]*?<\/thead>/i);
  const tbodyMatch = tableHtml.match(/<tbody[\s\S]*?<\/tbody>/i);
  if (!theadMatch || !tbodyMatch) {
    throw new Error(`Xiaomi MiMo ${region} table missing thead or tbody`);
  }

  const headers = [...theadMatch[0].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi)].map(match =>
    stripHtmlAndMarkdown(match[1]),
  );
  const expectedHeaders = [
    '推理类型',
    '模型名称',
    '输入（命中缓存）',
    '输入（未命中缓存）',
    '输出',
  ];
  if (
    headers.length !== expectedHeaders.length ||
    expectedHeaders.some((expected, index) => headers[index] !== expected)
  ) {
    throw new Error(
      `Xiaomi MiMo ${region} table headers changed: got [${headers.join(' | ')}]`,
    );
  }

  const rowMatches = [...tbodyMatch[0].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
  if (rowMatches.length === 0) {
    throw new Error(`Xiaomi MiMo ${region} table tbody has no rows`);
  }

  const parsed: ParsedRow[] = [];
  let activeMode: 'realtime' | 'batch' | null = null;
  let activeSpanRemaining = 0;

  for (const rowMatch of rowMatches) {
    const cells = [...rowMatch[1].matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/gi)].map(match => {
      const rowspanMatch = match[1].match(/rowspan\s*=\s*["']?(\d+)/i);
      return {
        rowspan: rowspanMatch ? Number.parseInt(rowspanMatch[1], 10) : 1,
        text: stripHtmlAndMarkdown(match[2]),
      };
    });

    let offset = 0;
    if (activeSpanRemaining > 0) {
      activeSpanRemaining -= 1;
    } else {
      const modeCell = cells[0];
      if (!modeCell) {
        throw new Error(`Xiaomi MiMo ${region} row missing 推理类型 cell`);
      }
      if (modeCell.text === '实时推理') {
        activeMode = 'realtime';
      } else if (modeCell.text === '批量推理') {
        activeMode = 'batch';
      } else {
        throw new Error(`Xiaomi MiMo ${region} unexpected 推理类型 "${modeCell.text}"`);
      }
      activeSpanRemaining = Math.max(0, modeCell.rowspan - 1);
      offset = 1;
    }

    if (!activeMode) {
      throw new Error(`Xiaomi MiMo ${region} row has no active inference mode`);
    }

    const expectedCellCount = offset + 4;
    if (cells.length !== expectedCellCount) {
      throw new Error(
        `Xiaomi MiMo ${region} row has ${cells.length} cells, expected ${expectedCellCount}`,
      );
    }

    const modelId = cells[offset].text;
    if (!modelId) {
      throw new Error(`Xiaomi MiMo ${region} row has empty model name`);
    }

    const cachedInput = parseMiMoPriceCell(
      cells[offset + 1].text,
      symbol,
      `${region}/${activeMode}/${modelId} cached input`,
    );
    const input = parseMiMoPriceCell(
      cells[offset + 2].text,
      symbol,
      `${region}/${activeMode}/${modelId} input`,
    );
    const output = parseMiMoPriceCell(
      cells[offset + 3].text,
      symbol,
      `${region}/${activeMode}/${modelId} output`,
    );

    if (cachedInput > input) {
      throw new Error(
        `Xiaomi MiMo ${region}/${activeMode}/${modelId}: cached (${cachedInput}) > input (${input})`,
      );
    }
    if (output > 0 && output < input) {
      throw new Error(
        `Xiaomi MiMo ${region}/${activeMode}/${modelId}: output (${output}) < input (${input})`,
      );
    }

    parsed.push({ mode: activeMode, modelId, cachedInput, input, output });
  }

  return parsed;
}

export function parseXiaomiMiMoMarkdown(
  markdown: string,
  region: MiMoRegion,
): { prices: ScrapedPrice[]; variants: ScrapedPriceVariant[] } {
  const { currency } = REGION_CONFIG[region];
  const tableHtml = extractLanguageModelTable(markdown, region);
  const rows = parseTableRows(tableHtml, region);

  const realtimeRows = rows.filter(row => row.mode === 'realtime');
  const batchByModel = new Map<string, ParsedRow>();
  for (const row of rows) {
    if (row.mode === 'batch') {
      if (batchByModel.has(row.modelId)) {
        throw new Error(`Xiaomi MiMo ${region}: duplicate batch row for ${row.modelId}`);
      }
      batchByModel.set(row.modelId, row);
    }
  }

  if (realtimeRows.length === 0) {
    throw new Error(`Xiaomi MiMo ${region}: no 实时推理 rows parsed`);
  }

  const prices: ScrapedPrice[] = [];
  const variants: ScrapedPriceVariant[] = [];
  const seenModels = new Set<string>();

  for (const row of realtimeRows) {
    if (seenModels.has(row.modelId)) {
      throw new Error(`Xiaomi MiMo ${region}: duplicate realtime row for ${row.modelId}`);
    }
    seenModels.add(row.modelId);

    const modelSlug = resolveXiaomiMiMoSlug(row.modelId);
    prices.push({
      modelName: row.modelId,
      modelSlug,
      inputPricePer1M: row.input,
      outputPricePer1M: row.output,
      cachedInputPricePer1M: row.cachedInput,
      isAvailable: true,
      currency,
    });

    variants.push({
      modelName: row.modelId,
      modelSlug,
      variantKey: 'realtime',
      variantName: 'Real-time API',
      variantKind: 'processing',
      sourceUrl: XIAOMI_MIMO_PRICING_URL,
      inputPricePer1M: row.input,
      outputPricePer1M: row.output,
      cachedInputPricePer1M: row.cachedInput,
      currency,
      priceUnit: 'per_1m_tokens',
      isAvailable: true,
      isPublic: true,
      isSelfService: true,
      isPartnerOnly: false,
      isHeadline: true,
      headlineRank: 0,
      headlineReason: `Official Xiaomi MiMo ${region} real-time pay-as-you-go list price.`,
    });

    const batch = batchByModel.get(row.modelId);
    if (batch) {
      variants.push({
        modelName: row.modelId,
        modelSlug,
        variantKey: 'batch',
        variantName: 'Batch API (50% off)',
        variantKind: 'batch',
        sourceUrl: XIAOMI_MIMO_PRICING_URL,
        inputPricePer1M: batch.input,
        outputPricePer1M: batch.output,
        cachedInputPricePer1M: batch.cachedInput,
        currency,
        priceUnit: 'per_1m_tokens',
        isAvailable: true,
        isPublic: true,
        isSelfService: true,
        isPartnerOnly: false,
        isHeadline: false,
        headlineRank: 1,
      });
    }
  }

  return { prices, variants };
}

async function scrapeXiaomiMiMoRegion(
  region: MiMoRegion,
  options: MiMoFetchOptions = {},
): Promise<ScraperResult> {
  const { source } = REGION_CONFIG[region];
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(XIAOMI_MIMO_PRICING_URL, {
      headers: {
        Accept: 'text/markdown, text/plain;q=0.9',
        'User-Agent': 'aiplans.dev pricing scraper (+https://aiplans.dev)',
      },
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    const markdown = await response.text();
    const { prices, variants } = parseXiaomiMiMoMarkdown(markdown, region);
    return {
      source,
      success: true,
      prices,
      variants,
    };
  } catch (error) {
    return {
      source,
      success: false,
      prices: [],
      errors: [error instanceof Error ? error.message : String(error)],
    };
  }
}

export async function scrapeXiaomiMiMoChinaDynamic(
  options: MiMoFetchOptions = {},
): Promise<ScraperResult> {
  return scrapeXiaomiMiMoRegion('china', options);
}

export async function scrapeXiaomiMiMoGlobalDynamic(
  options: MiMoFetchOptions = {},
): Promise<ScraperResult> {
  return scrapeXiaomiMiMoRegion('global', options);
}

if (require.main === module) {
  void runScraperCli(
    async () => {
      const [china, global] = await Promise.all([
        scrapeXiaomiMiMoChinaDynamic(),
        scrapeXiaomiMiMoGlobalDynamic(),
      ]);
      return {
        success: china.success && global.success,
        prices: [...china.prices, ...global.prices],
        china,
        global,
      };
    },
    result => console.log(JSON.stringify({ china: result.china, global: result.global }, null, 2)),
  );
}
