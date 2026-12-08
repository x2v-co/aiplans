/**
 * Qianliu API (千流 API) scraper — https://www.plusapi.cn/
 *
 * Public curated feed (verified 2026-12-08, no auth):
 *   GET https://raw.githubusercontent.com/xiaodilj-dev/qianliu-public-pricing/refs/heads/main/prices.json
 *
 * Shape: `{ success, schema_version, data:{ currency:"USD", price_unit:"per_1m_tokens",
 * models:[{ group_name, model_name, enabled, input_price, output_price, cache_*, note }] } }`.
 * These amounts are Qianliu retail rates in USD per 1M tokens. They are stored as
 * billed prices. Nothing here is an upstream list price, and nothing is FX-converted.
 *
 * Headline rule when one model has several groups (checked 2026-12-08):
 * prefer a stable full-quality route over a subscription-wrapper or opaque route.
 *   1. Self-Deployed-N  (operator deployment; lower N is the published primary)
 *   2. Azure / Vertex / AI Studio / deepseek / Doubao named upstreams
 *   3. Claude-Code, then Codex, Kiro, CLI-Grok
 *   4. Anti-Gemini last among known families (opaque versus the named Google routes)
 * Within a family the lower numeric suffix is the headline; the higher suffix
 * stays as a variant. Group names and the source note (context cap, delist
 * date, text-only audio caveat) are preserved. The register URL with `channel=`
 * is not used.
 *
 * NO FALLBACK DATA — fails loud when the payload shape changes.
 */

import type { ScrapedPrice, ScrapedPriceVariant, ScraperResult } from '../utils/validator';
import { validatePrice } from '../utils/validator';
import { runScraperCli } from './lib/cli-exit';

export const QIANLIU_PRICING_API = 'https://raw.githubusercontent.com/xiaodilj-dev/qianliu-public-pricing/refs/heads/main/prices.json';
const QIANLIU_PRICING_PAGE = 'https://www.plusapi.cn/pricing';

/**
 * Vendor model_name → canonical planprice slug. Checked against the public
 * sitemap on 2026-12-08. Dated OpenAI / ByteDance API ids map only where that
 * id is the catalog row's current model id, and the source id stays in notes.
 */
export const QIANLIU_MODEL_SLUGS: Record<string, string> = {
  'claude-fable-5-2': 'anthropic-claude-fable-5-2',
  'claude-opus-5-5': 'anthropic-claude-opus-5-5',
  'claude-sonnet-5-5': 'anthropic-claude-sonnet-5-5',
  'deepseek-v4-pro': 'deepseek-v4-pro',
  'deepseek-v4-pro-0813': 'deepseek-v4-pro-0813',
  'deepseek-v4.1-flash': 'deepseek-v4.1-flash',
  'doubao-seed-2-0-lite-260428': 'doubao-seed-2.0-lite',
  'doubao-seed-2-1-pro-260915': 'doubao-seed-2.1-pro',
  'gemini-3.5-flash': 'gemini-3.5-flash',
  'gemini-3.5-flash-lite': 'gemini-3.5-flash-lite',
  'gemini-4-carbon': 'gemini-4-carbon',
  'gemini-4-neon': 'gemini-4-neon',
  'glm-5.3': 'glm-5.3',
  'glm-5.3-flash': 'glm-5.3-flash',
  'gpt-4o-mini-2024-07-18': 'gpt-4o-mini',
  'gpt-6.2-astra': 'gpt-6.2-astra',
  'gpt-6.2-sol': 'gpt-6.2-sol',
  'grok-4.7': 'grok-4.7',
  'kimi-k3.1-pro': 'moonshotai-kimi-k3-1-pro',
  'qwen4-max': 'qwen-qwen4-max',
};

/** Fail loud if a silent payload change shrinks the mapped catalog. */
export const MIN_QIANLIU_PRICES = 16;

interface QianliuRow {
  model_name?: unknown;
  group_name?: unknown;
  enabled?: unknown;
  input_price?: unknown;
  output_price?: unknown;
  cache_input_price?: unknown;
  cache_create_price?: unknown;
  cache_create_price_1h?: unknown;
  note?: unknown;
}

interface QianliuPayload {
  success?: unknown;
  schema_version?: unknown;
  data?: {
    currency?: unknown;
    price_unit?: unknown;
    updated_at?: unknown;
    models?: unknown;
  };
}

interface Candidate {
  row: QianliuRow;
  group: string;
  sourceName: string;
  slug: string;
  input: number;
  output: number;
  cachedInput: number | null;
  cacheCreate: number | null;
  cacheCreate1h: number | null;
  note: string | null;
}

export interface ParsedQianliuCatalog {
  prices: ScrapedPrice[];
  variants: ScrapedPriceVariant[];
  errors: string[];
  skipped: string[];
}

function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function money(value: number): string {
  return value.toFixed(6).replace(/\.?0+$/, '');
}

function asPrice(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return round6(value);
}

/** Lower is a better headline. Unknown families sort after the documented ones. */
export function qianliuHeadlineRank(group: string): number {
  const suffix = Number((group.match(/(\d+)\s*$/) ?? [])[1] ?? '1');
  const n = Number.isFinite(suffix) && suffix > 0 ? suffix : 1;
  const name = group.toLowerCase();
  if (name.startsWith('self-deployed')) return 10 + n;
  if (name.startsWith('azure-')) return 20 + n;
  if (name.startsWith('vertex-')) return 30 + n;
  if (name.startsWith('aistudio-')) return 40 + n;
  if (name.startsWith('deepseek-')) return 50 + n;
  if (name.startsWith('doubao-')) return 60 + n;
  if (name.startsWith('claude-code')) return 70 + n;
  if (name.startsWith('codex-')) return 80 + n;
  if (name.startsWith('kiro-')) return 90 + n;
  if (name.startsWith('cli-grok')) return 100 + n;
  if (name.startsWith('anti-gemini')) return 110 + n;
  return 200 + n;
}

function pickHeadline(candidates: Candidate[]): Candidate {
  return [...candidates].sort((a, b) => {
    const rank = qianliuHeadlineRank(a.group) - qianliuHeadlineRank(b.group);
    if (rank !== 0) return rank;
    return a.group.localeCompare(b.group);
  })[0];
}

function buildNotes(headline: Candidate, alternatives: Candidate[], updatedAt?: string): string {
  const parts = [
    `Qianliu ${headline.group} tier selected as the stable self-service headline (USD per 1M)`,
  ];
  const others = alternatives.filter(candidate => candidate !== headline);
  if (others.length > 0) {
    parts.push(`other public groups: ${others.map(candidate => `${candidate.group} $${money(candidate.input)}/$${money(candidate.output)} per 1M`).join(', ')}`);
  }
  if (headline.sourceName !== headline.slug) parts.push(`source model_name ${headline.sourceName}`);
  if (headline.note) parts.push(headline.note);
  if (updatedAt) parts.push(`source updated_at ${updatedAt}`);
  parts.push(QIANLIU_PRICING_PAGE);
  return parts.join('; ');
}

export function parseQianliuPayload(payload: QianliuPayload): ParsedQianliuCatalog {
  if (!payload || typeof payload !== 'object') throw new Error('pricing payload was not an object');
  if (payload.success !== true) throw new Error('pricing endpoint returned success!=true');
  if (typeof payload.schema_version !== 'string' || !payload.schema_version.startsWith('1.')) {
    throw new Error(`unexpected schema_version ${String(payload.schema_version ?? '(missing)')}`);
  }
  const data = payload.data;
  if (!data || !Array.isArray(data.models)) throw new Error('pricing endpoint returned no data.models array');
  if (data.currency !== 'USD') throw new Error(`unexpected currency ${String(data.currency ?? '(missing)')} — expected USD`);
  if (data.price_unit !== 'per_1m_tokens') {
    throw new Error(`unexpected price_unit ${String(data.price_unit ?? '(missing)')} — expected per_1m_tokens`);
  }
  const updatedAt = typeof data.updated_at === 'string' ? data.updated_at : undefined;

  const errors: string[] = [];
  const skipped: string[] = [];
  const bySlug = new Map<string, Candidate[]>();

  for (const row of data.models as QianliuRow[]) {
    const sourceName = typeof row.model_name === 'string' ? row.model_name.trim() : '';
    const group = typeof row.group_name === 'string' ? row.group_name.trim() : '';
    if (!sourceName || !group) {
      errors.push('row missing model_name or group_name');
      continue;
    }
    if (row.enabled !== true) {
      skipped.push(`${sourceName}/${group}: disabled`);
      continue;
    }
    const slug = QIANLIU_MODEL_SLUGS[sourceName];
    if (!slug) {
      skipped.push(`${sourceName}: no canonical model mapping`);
      continue;
    }
    if (row.input_price === null || row.output_price === null) {
      skipped.push(`${sourceName}/${group}: null published price`);
      continue;
    }
    const input = asPrice(row.input_price);
    const output = asPrice(row.output_price);
    if (input === null || output === null) {
      errors.push(`${sourceName}/${group}: input/output are not finite numbers`);
      continue;
    }
    if (!validatePrice(input) || !validatePrice(output)) {
      errors.push(`${sourceName}/${group}: price out of range $${input}/$${output}`);
      continue;
    }
    if (output < input) {
      errors.push(`${sourceName}/${group}: output < input $${output} < $${input}`);
      continue;
    }
    const list = bySlug.get(slug) ?? [];
    list.push({
      row,
      group,
      sourceName,
      slug,
      input,
      output,
      cachedInput: asPrice(row.cache_input_price),
      cacheCreate: asPrice(row.cache_create_price),
      cacheCreate1h: asPrice(row.cache_create_price_1h),
      note: typeof row.note === 'string' && row.note.trim() ? row.note.trim() : null,
    });
    bySlug.set(slug, list);
  }

  const prices: ScrapedPrice[] = [];
  const variants: ScrapedPriceVariant[] = [];
  for (const candidates of bySlug.values()) {
    const headline = pickHeadline(candidates);
    const cachedInput = headline.cachedInput !== null && headline.cachedInput >= 0 && headline.cachedInput <= headline.input
      ? headline.cachedInput
      : undefined;
    prices.push({
      modelName: headline.slug,
      modelSlug: headline.slug,
      inputPricePer1M: headline.input,
      outputPricePer1M: headline.output,
      cachedInputPricePer1M: cachedInput,
      isAvailable: true,
      currency: 'USD',
      notes: buildNotes(headline, candidates, updatedAt),
    });
    for (const candidate of candidates) {
      const isHeadline = candidate === headline;
      const candidateCache = candidate.cachedInput !== null && candidate.cachedInput >= 0 && candidate.cachedInput <= candidate.input
        ? candidate.cachedInput
        : undefined;
      variants.push({
        modelName: candidate.slug,
        modelSlug: candidate.slug,
        variantKey: candidate.group,
        variantName: candidate.group,
        variantKind: 'service_group',
        sourceGroupKey: candidate.group,
        sourceGroupName: candidate.group,
        sourceUpdatedAt: updatedAt,
        sourceUrl: QIANLIU_PRICING_API,
        inputPricePer1M: candidate.input,
        outputPricePer1M: candidate.output,
        cachedInputPricePer1M: candidateCache,
        cacheCreatePricePer1M: candidate.cacheCreate !== null && candidate.cacheCreate >= 0 ? candidate.cacheCreate : undefined,
        currency: 'USD',
        priceUnit: 'per_1m_tokens',
        isAvailable: true,
        isPublic: true,
        isSelfService: true,
        isPartnerOnly: false,
        isHeadline,
        headlineRank: qianliuHeadlineRank(candidate.group),
        headlineReason: isHeadline
          ? 'Stable full-quality route preferred: self-deployed, then named cloud upstreams, then subscription-wrapper groups. Lower numeric suffix wins inside a family.'
          : undefined,
        constraints: {
          source_model_name: candidate.sourceName,
          cache_create_price_1h: candidate.cacheCreate1h,
        },
        notes: buildNotes(candidate, candidates, updatedAt),
      });
    }
  }

  return { prices, variants, errors, skipped };
}

export async function scrapeQianliuDynamic(): Promise<ScraperResult> {
  const startTime = Date.now();
  try {
    console.log('🔄 Fetching Qianliu pricing...');
    const response = await fetch(QIANLIU_PRICING_API, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'aiplans.dev pricing scraper (+https://aiplans.dev)',
      },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    const payload = await response.json() as QianliuPayload;
    const parsed = parseQianliuPayload(payload);
    const errors = [...parsed.errors];
    if (parsed.prices.length < MIN_QIANLIU_PRICES) {
      errors.push(`only ${parsed.prices.length} mapped prices (minimum ${MIN_QIANLIU_PRICES}) — catalog or mapping changed`);
    }
    if (parsed.skipped.length > 0) {
      console.log(`⏭  Skipped ${parsed.skipped.length} rows:`);
      for (const reason of parsed.skipped) console.log(`    - ${reason}`);
    }
    console.log(`✅ Qianliu scrape completed in ${Date.now() - startTime}ms`);
    console.log(`   - Models priced: ${parsed.prices.length}`);
    console.log(`   - Errors: ${errors.length}`);
    return {
      source: 'Qianliu',
      success: errors.length === 0 && parsed.prices.length > 0,
      prices: parsed.prices,
      variants: parsed.variants,
      errors: errors.length > 0 ? errors : undefined,
    };
  } catch (error) {
    console.error('❌ Qianliu scrape failed:', error);
    return { source: 'Qianliu', success: false, prices: [], errors: [String(error)] };
  }
}

if (require.main === module) {
  void runScraperCli(scrapeQianliuDynamic, result => {
    console.log(JSON.stringify({
      source: result.source,
      success: result.success,
      errors: result.errors,
      count: result.prices.length,
      sample: result.prices.slice(0, 8),
    }, null, 2));
  });
}
