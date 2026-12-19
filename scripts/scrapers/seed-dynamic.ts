/**
 * Volcengine Ark online inference prices from the official model table.
 *
 * 2026-12-19: The old URL (https://docs.volcengine.com/docs/82379/1544106?lang=zh)
 * now redirects to https://docs.volcengine.com/docs/ark/model-pricing?lang=zh,
 * and the "在线推理（常规）" table inserted separate audio columns for input and
 * cache hit. Column indices are therefore resolved dynamically from the header
 * row, and table selection explicitly targets the regular online-inference table
 * (first table containing doubao-seed-2.1-pro with a 缓存存储 column, excluding
 * 低延迟/低优/批量 tables).
 */
import type { ScraperResult } from '../utils/validator';
import { PlaywrightScraper, type PriceData } from './lib/playwright-scraper';

export const SEED_PRICING_URL = 'https://docs.volcengine.com/docs/ark/model-pricing?lang=zh';

const EXCLUDED_TABLE_HEADING = /低延迟|低优|批量/;

function clean(text: string): string {
  return text.replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
}

function numeric(text: string | undefined): number | undefined {
  const value = clean(text ?? '');
  return /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : undefined;
}

export interface SeedTableCandidate {
  rows: string[][];
  heading?: string;
}

/**
 * Pick the regular "在线推理（常规）" table from candidate tables on the Ark
 * pricing page. Never selects 低延迟/低优/批量 tables; among remaining tables
 * containing doubao-seed-2.1-pro, prefers the first whose header includes 缓存存储.
 */
export function selectRegularSeedTable(candidates: SeedTableCandidate[]): string[][] | null {
  const matching = candidates.filter(candidate => {
    if (candidate.heading && EXCLUDED_TABLE_HEADING.test(candidate.heading)) return false;
    return candidate.rows.some(row =>
      row.some(cell => clean(cell).toLowerCase().includes('doubao-seed-2.1-pro'))
    );
  });
  if (matching.length === 0) return null;
  const withCacheStorage = matching.find(candidate =>
    (candidate.rows[0] ?? []).some(cell => clean(cell).includes('缓存存储'))
  );
  return (withCacheStorage ?? matching[0]).rows;
}

interface SeedColumns {
  modelIdx: number;
  conditionIdx: number;
  inputIdx: number;
  cachedIdx: number;
  outputIdx: number;
}

function resolveSeedColumns(headerRow: string[]): SeedColumns | null {
  const headers = headerRow.map(clean);
  const modelIdx = headers.findIndex(h => h.includes('模型'));
  const conditionIdx = headers.findIndex(h => h.includes('条件'));

  let inputIdx = headers.findIndex(h => h.includes('输入') && h.includes('非音频') && !h.includes('缓存'));
  if (inputIdx < 0) {
    inputIdx = headers.findIndex(h => h.startsWith('输入') && !h.includes('音频') && !h.includes('缓存'));
  }

  let cachedIdx = headers.findIndex(h => h.includes('缓存命中') && h.includes('非音频'));
  if (cachedIdx < 0) {
    cachedIdx = headers.findIndex(h => h.includes('缓存命中') && !h.includes('音频'));
  }

  let outputIdx = headers.findIndex(h => h.includes('输出') && !h.includes('缓存') && !h.includes('音频'));
  if (outputIdx < 0) {
    outputIdx = headers.findIndex(h => h.includes('输出') && !h.includes('缓存'));
  }

  if (inputIdx < 0 || outputIdx < 0) return null;
  return {
    modelIdx: modelIdx >= 0 ? modelIdx : 0,
    conditionIdx: conditionIdx >= 0 ? conditionIdx : 1,
    inputIdx,
    cachedIdx,
    outputIdx,
  };
}

/**
 * Pure parser for the Volcengine Ark online-inference pricing table.
 * Resolves column indices from the header row so both the 2026-12 audio-split
 * layout and the legacy layout parse reliably.
 */
export function parseSeedTable(rows: string[][]): PriceData[] {
  if (rows.length < 2) return [];
  const cols = resolveSeedColumns(rows[0]);
  if (!cols) return [];

  // doubao-seed-1.6/1.8 tier models are billed by BOTH input-length band
  // ([0,32K], (32K,128K], …) and output length: responses ≤200 output
  // tokens get a short-output price, all longer responses the standard one
  // (e.g. ¥2 vs ¥8 per 1M). Rows share one rowspan model-name cell, so the
  // continuation rows arrive with an empty first cell. We keep the base
  // [0,32K] input/cache price and always take the STANDARD output tier
  // (0.2K,+∞); the ≤0.2K tier understates normal chat/agent output 4x.
  interface SeedEntry { input?: number; cached?: number; output?: number; band?: number | null }
  const byModel = new Map<string, SeedEntry>();
  let current = '';
  for (const cells of rows.slice(1)) {
    const firstName = clean(cells[cols.modelIdx] ?? '').toLowerCase();
    if (/^doubao-/.test(firstName)) {
      current = firstName;
      if (!byModel.has(current)) byModel.set(current, { band: undefined });
    } else if (firstName !== '') {
      // A different product's row (glm-*, coze-*, etc.); stop attributing tiers.
      current = '';
      continue;
    }
    if (!current) continue;
    const entry = byModel.get(current);
    if (!entry) continue;
    const condition = clean(cells[cols.conditionIdx] ?? '');
    // Each model's bands are listed shortest first; the first row fixes the
    // base band ([0,32K] for Seed 1.x/2.0, [0,256K] for 2.1, [0,1024K] for
    // evolving). Longer input bands are different products price-wise and
    // must not overwrite base-band values.
    const bandMatch = condition.match(/输入长度\s*\[\s*0\s*,\s*(\d+)/);
    const band: number | null = bandMatch ? Number(bandMatch[1]) : null;
    if (entry.band === undefined) entry.band = band;
    if (band !== entry.band) continue;
    const tieredOutput = condition.includes('输出长度');
    const isStandardOutputTier = /\(0\s*[,.]\s*2\s*,/.test(condition);
    if (tieredOutput && !isStandardOutputTier) continue;

    if (entry.input == null && numeric(cells[cols.inputIdx]) != null) {
      entry.input = numeric(cells[cols.inputIdx]);
      entry.cached = cols.cachedIdx >= 0 ? numeric(cells[cols.cachedIdx]) : undefined;
    }
    const out = numeric(cells[cols.outputIdx]);
    if (out != null && entry.output == null) entry.output = out;
  }

  const prices: PriceData[] = [];
  for (const [modelName, entry] of byModel) {
    if (entry.input == null || entry.output == null || entry.input <= 0 || entry.output < entry.input) continue;
    prices.push({
      modelName,
      inputPricePer1M: entry.input,
      outputPricePer1M: entry.output,
      cachedInputPricePer1M: entry.cached,
      contextWindow: 256_000,
      isAvailable: true,
      currency: 'CNY',
    });
  }
  return prices;
}

class SeedScraper extends PlaywrightScraper {
  constructor() {
    super({ blockResources: false, timeout: 60_000 });
  }

  getSourceName(): string { return 'Seed-Volcengine'; }
  getSourceUrl(): string { return SEED_PRICING_URL; }

  async scrape(): Promise<ScraperResult> {
    await this.navigate(SEED_PRICING_URL);
    await this.page!.waitForTimeout(5_000);
    const matchingTables = this.page!.locator('table').filter({ hasText: 'doubao-seed-2.1-pro' });
    // devbox (SG) → volcengine.com docs hydrates slowly; 15s timed out on ~1 in 3 runs.
    await matchingTables.first().waitFor({ state: 'attached', timeout: 45_000 });

    const candidates = await matchingTables.evaluateAll(elements => elements.map(table => {
      const rows = Array.from(table.querySelectorAll('tr')).map(row =>
        Array.from(row.querySelectorAll('th,td')).map(cell => cell.textContent ?? '')
      );
      // Find nearest preceding heading in document order to guard against 低延迟/低优/批量 tables.
      let heading = '';
      let cursor: Element | null = table;
      while (cursor && !heading) {
        let prev = cursor.previousElementSibling;
        while (prev) {
          if (/^H[1-6]$/.test(prev.tagName)) {
            heading = prev.textContent ?? '';
            break;
          }
          const nested = prev.querySelectorAll('h1,h2,h3,h4,h5,h6');
          if (nested.length > 0) {
            heading = nested[nested.length - 1].textContent ?? '';
            break;
          }
          prev = prev.previousElementSibling;
        }
        cursor = cursor.parentElement;
      }
      return { rows, heading };
    }));

    const selectedRows = selectRegularSeedTable(candidates);
    const prices = selectedRows ? parseSeedTable(selectedRows) : [];

    const errors = prices.length === 0
      ? ['No Doubao online inference prices found in the official Ark table']
      : undefined;
    return { source: this.getSourceName(), success: prices.length > 0, prices, errors };
  }
}

export async function scrapeSeedDynamic(): Promise<ScraperResult> {
  return new SeedScraper().run() as Promise<ScraperResult>;
}

if (require.main === module) {
  scrapeSeedDynamic().then(result => console.log(JSON.stringify(result, null, 2)));
}
