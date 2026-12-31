/**
 * Tencent Hunyuan official list prices from the published pricing table.
 *
 * 2026-12-19: The old Hunyuan pricing doc
 * (https://cloud.tencent.com/document/product/1729/97731) now 301-redirects to
 * https://cloud.tencent.com/document/product/1823/130054 (TokenHub 计费方式),
 * which has no 刊例价 table, and headless Chromium hits an anti-bot challenge.
 * The current official TokenHub price list is at
 * https://cloud.tencent.com/document/product/1823/130055 ("模型价格"), served
 * as SSR HTML via fetch with a normal browser UA.
 *
 * Safety: The TokenHub table lists new Hy4/Hy3/Hy-MT3 models (Hy4 has a
 * limited-time discount, and international Hy4 lives
 * under provider `tencent`) plus third-party vendors, while most legacy
 * `hunyuan` DB rows (hunyuan-a13b, hunyuan-t1-vision, hunyuan-translation,
 * hunyuan-translation-lite, hunyuan-turbos-vision, hy-vision-1.5) are absent.
 * This scraper therefore runs refresh-only (not fullCatalog, createProducts:
 * false in scripts/index-dynamic.ts) and only maps existing models. Hy4.1 Flash uses
 * the older request ID hy4-flash, so the displayed version is essential.
 */
import type { ScrapedPrice, ScraperResult } from '../utils/validator';

export const HUNYUAN_PRICING_URL = 'https://cloud.tencent.com/document/product/1823/130055';
const HUNYUAN_SOURCE = 'Hunyuan-Tencent';

const LEGACY_HUNYUAN_SLUGS = new Set([
  'hunyuan-a13b',
  'hunyuan-role',
  'hunyuan-t1-vision',
  'hunyuan-translation',
  'hunyuan-translation-lite',
  'hunyuan-turbos-vision',
  'hy-vision-1.5',
  'hy-vision-1.5-instruct',
]);

function canonicalModel(raw: string): string | null {
  const clean = raw.trim().toLowerCase().replace(/\s+/g, '-');
  if (clean === 'tencent-hy-vision-1.5-instruct') return 'hy-vision-1.5-instruct';
  if (!/^(hunyuan|tencent-hy)/.test(clean)) return null;
  // Non-chat products share the pricing table but are not LLM API prices.
  if (/(^|-)(embedding|vision-video|video|tts|asr|rerank)(-|$)/.test(clean)) return null;
  return clean;
}

/**
 * True for Tencent model names. The scraper canonicalizes the Tencent HY line
 * to bare `hy-*` names (e.g. hy-vision-1.5-instruct), which contain neither
 * "hunyuan" nor "tencent", so name-based provider inference must match them.
 */
export function isTencentModelName(name: string): boolean {
  const n = name.toLowerCase();
  return n.includes('hunyuan') || n.includes('tencent') || /^hy-/.test(n);
}

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

function cleanCell(text: string): string {
  return decodeEntities(text.replace(/<[^>]+>/g, ' '))
    .replace(/[\s\uFEFF\u200B-\u200D]+/g, ' ')
    .trim();
}

function parseNumeric(text: string | undefined): number | undefined {
  const value = (text ?? '').replace(/[\s\uFEFF\u200B-\u200D]+/g, '').trim();
  return /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : undefined;
}

/**
 * Extract the first TokenHub language-model token pricing table (广州 region)
 * as a 2D array of cell texts. The second matching table is 新加坡 with
 * different prices and must not be used.
 */
export function extractTokenHubTableRows(html: string): string[][] {
  const tables = html.match(/<table[\s\S]*?<\/table>/gi) ?? [];
  for (const table of tables) {
    const trs = table.match(/<tr[\s\S]*?<\/tr>/gi) ?? [];
    if (trs.length < 2) continue;
    const rows = trs.map(tr =>
      (tr.match(/<t[hd]\b[^>]*>[\s\S]*?<\/t[hd]>/gi) ?? []).map(cleanCell)
    );
    const header = rows[0] ?? [];
    const hasModelCol = header.some(h => /model\s*[（(]\s*调用参数\s*[）)]/i.test(h));
    const hasInputCol = header.some(h => h.includes('推理输入'));
    if (hasModelCol && hasInputCol) {
      return rows;
    }
  }
  return [];
}

export interface TokenHubHyRow {
  modelId: string;
  inputPricePer1M: number;
  outputPricePer1M: number;
  cachedInputPricePer1M?: number;
}

/**
 * Parse Tencent Hy/Hunyuan rows from the TokenHub token-pricing table,
 * excluding all third-party vendors (DeepSeek, GLM, Kimi, MiniMax, Qwen, etc.).
 */
export function extractTokenHubHyEntries(rows: string[][]): Map<string, TokenHubHyRow> {
  const entries = new Map<string, TokenHubHyRow>();
  if (rows.length < 2) return entries;

  const header = rows[0];
  const modelIdx = header.findIndex(h => /model\s*[（(]\s*调用参数\s*[）)]/i.test(h));
  const inputIdx = header.findIndex(h => h.includes('推理输入'));
  const outputIdx = header.findIndex(h => h.includes('推理输出'));
  const cacheIdx = header.findIndex(h => h.includes('缓存命中'));
  if (modelIdx < 0 || inputIdx < 0 || outputIdx < 0) return entries;

  for (const cells of rows.slice(1)) {
    const rawModelCell = (cells[modelIdx] ?? '').trim();
    if (!rawModelCell) continue;

    const hyIds = rawModelCell
      .split(/[\s,，、/]+/)
      .map(s => s.trim().toLowerCase())
      .filter(id => /^(hy|hunyuan)/.test(id));
    if (hyIds.length === 0) continue;

    const input = parseNumeric(cells[inputIdx]);
    const output = parseNumeric(cells[outputIdx]);
    if (input == null || output == null || input <= 0 || output < input) continue;

    const cached = cacheIdx >= 0 ? parseNumeric(cells[cacheIdx]) : undefined;
    for (const modelId of hyIds) {
      if (entries.has(modelId)) continue;
      entries.set(modelId, {
        modelId,
        inputPricePer1M: input,
        outputPricePer1M: output,
        cachedInputPricePer1M: cached,
      });
    }
  }
  return entries;
}

/**
 * Map TokenHub Hy rows strictly to existing legacy `hunyuan` slugs that can be
 * matched unambiguously. Never emits new hy4/hy3/hy-mt3 products.
 */
export function parseTokenHubRows(rows: string[][]): ScrapedPrice[] {
  const hyEntries = extractTokenHubHyEntries(rows);
  if (hyEntries.size === 0) return [];

  const prices: ScrapedPrice[] = [];
  const emitted = new Set<string>();

  for (const slug of LEGACY_HUNYUAN_SLUGS) {
    const exact = hyEntries.get(slug);
    if (!exact) continue;
    prices.push({
      modelName: slug,
      modelSlug: slug,
      inputPricePer1M: exact.inputPricePer1M,
      outputPricePer1M: exact.outputPricePer1M,
      cachedInputPricePer1M: exact.cachedInputPricePer1M,
      contextWindow: slug.includes('vision') ? 32_000 : 128_000,
      isAvailable: true,
      currency: 'CNY',
    });
    emitted.add(slug);
  }

  // TokenHub lists both `hy-role` and `hunyuan-role-latest` for role-play.
  // Only map to legacy `hunyuan-role` when both rows exist and agree exactly
  // on input/output prices (and cache price if present).
  if (!emitted.has('hunyuan-role')) {
    const hyRole = hyEntries.get('hy-role');
    const hyRoleLatest = hyEntries.get('hunyuan-role-latest');
    if (
      hyRole &&
      hyRoleLatest &&
      hyRole.inputPricePer1M === hyRoleLatest.inputPricePer1M &&
      hyRole.outputPricePer1M === hyRoleLatest.outputPricePer1M &&
      hyRole.cachedInputPricePer1M === hyRoleLatest.cachedInputPricePer1M
    ) {
      prices.push({
        modelName: 'hunyuan-role',
        modelSlug: 'hunyuan-role',
        inputPricePer1M: hyRole.inputPricePer1M,
        outputPricePer1M: hyRole.outputPricePer1M,
        cachedInputPricePer1M: hyRole.cachedInputPricePer1M,
        contextWindow: 128_000,
        isAvailable: true,
        currency: 'CNY',
      });
      emitted.add('hunyuan-role');
    }
  }

  return prices;
}

/**
 * Legacy fallback: row texts of the old server-rendered 刊例价 table.
 */
export function extractListPriceRows(html: string): string[] {
  const tables = html.match(/<table[\s\S]*?<\/table>/gi) ?? [];
  const table = tables.find(t => t.includes('刊例价'));
  if (!table) return [];
  return (table.match(/<tr[\s\S]*?<\/tr>/gi) ?? [])
    .map(row => decodeEntities(row.replace(/<[^>]+>/g, ' ')).replace(/[\s\uFEFF\u200B]+/g, ' ').trim());
}

export function parseListPriceRows(rows: string[]): ScrapedPrice[] {
  const prices: ScrapedPrice[] = [];
  const seen = new Set<string>();
  for (const text of rows) {
    const match = text.replace(/[\s\uFEFF\u200B]+/g, ' ').trim()
      .match(/^(.*?)输入[：:]\s*([\d.]+)\s*元\s*输出[：:]\s*([\d.]+)\s*元/i);
    if (!match) continue;
    const modelName = canonicalModel(match[1]);
    if (!modelName || seen.has(modelName)) continue;
    const input = Number(match[2]);
    const output = Number(match[3]);
    if (input <= 0 || output < input) continue;
    prices.push({
      modelName,
      modelSlug: modelName,
      inputPricePer1M: input,
      outputPricePer1M: output,
      contextWindow: modelName.includes('vision') ? 32_000 : 128_000,
      isAvailable: true,
      currency: 'CNY',
    });
    seen.add(modelName);
  }
  return prices;
}

// TokenHub reuses hy4-flash for two versions. Only the explicitly named
// Guangzhou Hy4.1 Flash row can update the existing 4.1 model.
export function guangzhouFlash(html: string): ScrapedPrice | undefined {
  const first = html.match(/<table[\s\S]*?<\/table>/i);
  if (!first || !cleanCell(html.slice(0, first.index)).endsWith('按 Token 计费（后付费） 广州 新加坡')) return;
  const [headers, ...rows] = extractTokenHubTableRows(first[0]);
  if (!headers || headers.slice(0, 7).join('|') !==
      '模型名称|model（调用参数）|条件 （token）|峰谷计费|推理输入 （元/百万 tokens）|推理输出 （元/百万 tokens）|缓存命中 （元/百万 tokens）') return;
  const matches = rows.filter(r => r[1] === 'hy4-flash' || r[0] === 'Hy4.1 flash');
  if (matches.length !== 1) return;
  const [name, id, condition, schedule, input, output, cache, ...extra] = matches[0];
  if (name !== 'Hy4.1 flash' || id !== 'hy4-flash' || condition !== '-' || schedule !== '-' ||
      extra.some(value => value !== '-')) return;
  const [i, o, c] = [input, output, cache].map(parseNumeric);
  if (!i || !o || !c || !Number.isFinite(i + o + c) || o < i || c > i) return;
  return {
    modelName: 'Tencent Hy4.1 Flash', modelSlug: 'tencent-hy4-1-flash',
    inputPricePer1M: i, outputPricePer1M: o, cachedInputPricePer1M: c,
    currency: 'CNY', isAvailable: true,
    notes: `Tencent TokenHub Guangzhou, Hy4.1 flash (hy4-flash), CNY per million tokens. ${HUNYUAN_PRICING_URL}`,
  };
}

export async function scrapeHunyuanDynamic(): Promise<ScraperResult> {
  try {
    const res = await fetch(HUNYUAN_PRICING_URL, {
      headers: { 'User-Agent': BROWSER_UA, 'Accept-Language': 'zh-CN,zh;q=0.9' },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      return {
        source: HUNYUAN_SOURCE,
        success: false,
        prices: [],
        errors: [`Failed to fetch Hunyuan TokenHub pricing page (${HUNYUAN_PRICING_URL}): HTTP ${res.status}`],
      };
    }

    const html = await res.text();
    const tokenHubRows = extractTokenHubTableRows(html);
    let prices: ScrapedPrice[] = [];
    const warnings: string[] = [];
    if (tokenHubRows.length > 0) {
      prices = parseTokenHubRows(tokenHubRows);
      const flash = guangzhouFlash(html);
      if (flash) {
        if (!prices.length) warnings.push('No matching legacy Hunyuan quotes. Their rates and verification dates are unchanged.');
        prices.push(flash);
      }
    } else {
      // Legacy fallback only when the old 刊例价 table is present.
      const legacyRows = extractListPriceRows(html);
      if (legacyRows.length > 0) {
        prices = parseListPriceRows(legacyRows);
      }
    }

    if (prices.length === 0) {
      return {
        source: HUNYUAN_SOURCE,
        success: false,
        prices: [],
        errors: [`No matching Hunyuan prices found in ${HUNYUAN_PRICING_URL}`],
      };
    }

    return { source: HUNYUAN_SOURCE, success: true, prices, warnings };
  } catch (error) {
    return {
      source: HUNYUAN_SOURCE,
      success: false,
      prices: [],
      errors: [`Failed to scrape Hunyuan pricing (${HUNYUAN_PRICING_URL}): ${String(error)}`],
    };
  }
}

if (require.main === module) {
  scrapeHunyuanDynamic().then(result => console.log(JSON.stringify(result, null, 2)));
}
