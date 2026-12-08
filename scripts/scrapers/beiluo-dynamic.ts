/**
 * 北洛API / Beiluo API scraper — https://beiluoxi.xyz
 *
 * Public curated feed (verified 2026-12-08, no auth):
 *   GET https://beiluoxi.xyz/api/provider/pricing
 *
 * Shape matches the other curated feeds: `{ success, schema_version, data:{
 * currency:"CNY", price_unit:"per_1m_tokens", models:[...] } }`. Amounts are
 * already RMB per 1M tokens (the operator says recharge multipliers are baked
 * in). They are stored as CNY. Nothing is FX-converted to USD.
 *
 * The feed has many marketing-named groups (~362 rows on 2026-12-08). Public
 * docs say a user picks a group when creating an API key, so a group that is
 * in this feed is treated as self-service unless the name itself says it is
 * not a normal public tier:
 *   - skipped entirely: 蒸馏 / 可蒸 / 可破 / 破解, 大客户 (key-account only),
 *     客服专供, and 生图 (image / per-call, not this token channel)
 *   - image, tts, and nano-banana model names are not mapped
 * Headline, among the groups that remain (fuller published rate, not the cheapest):
 *   1. 正价 / 企业正价 (and not 特价)
 *   2. 企业版
 *   3. 官key / 官转, excluding 兜底 / 特价 / 福利 / 特惠
 *   4. any other group that is not 福利 / 特价 / 特惠 / 砸盘 / 价格战
 *   5. those promo-named groups only when nothing stabler is listed
 * Inside one class the higher input+output rate wins, then the group name.
 * Every kept group is stored as a variant. Group names are copied as published.
 *
 * NO FALLBACK DATA — fails loud when the payload shape changes.
 */

import type { ScrapedPrice, ScrapedPriceVariant, ScraperResult } from '../utils/validator';
import { validatePrice } from '../utils/validator';
import { runScraperCli } from './lib/cli-exit';

export const BEILUO_PRICING_API = 'https://beiluoxi.xyz/api/provider/pricing';
const BEILUO_DOCS = 'https://beiluoxi.xyz/help/_full.html';

/** Vendor model_name → canonical planprice slug. Sitemap check 2026-12-08. */
export const BEILUO_MODEL_SLUGS: Record<string, string> = {
  'MiniMax-M3': 'minimax-m3',
  'MiniMax-M3.1-Flash': 'minimax-m3.1-flash',
  'MiniMax-M4': 'minimax-minimax-m4',
  'claude-fable-5': 'anthropic-claude-fable-5',
  'claude-fable-5-1': 'anthropic-claude-fable-5-1',
  'claude-fable-5-2': 'anthropic-claude-fable-5-2',
  'claude-haiku-4-5': 'anthropic-claude-haiku-4-5',
  'claude-haiku-5-5': 'claude-haiku-5.5',
  'claude-opus-4-5': 'claude-opus-4.5',
  'claude-opus-4-6': 'anthropic-claude-opus-4-6',
  'claude-opus-4-7': 'anthropic-claude-opus-4-7',
  'claude-opus-4-8': 'anthropic-claude-opus-4-8',
  'claude-opus-5': 'anthropic-claude-opus-5',
  'claude-opus-5-5': 'anthropic-claude-opus-5-5',
  'claude-sonnet-4-6': 'anthropic-claude-sonnet-4-6',
  'claude-sonnet-5': 'anthropic-claude-sonnet-5',
  'claude-sonnet-5-5': 'anthropic-claude-sonnet-5-5',
  'deepseek-v4-flash': 'deepseek-v4-flash',
  'deepseek-v4-flash-0731': 'deepseek-v4-flash-0731',
  'deepseek-v4-pro': 'deepseek-v4-pro',
  'deepseek-v4-pro-0813': 'deepseek-v4-pro-0813',
  'deepseek-v4.1-flash': 'deepseek-v4.1-flash',
  'deepseek-v4.1-flash-1017': 'deepseek-v4.1-flash-1017',
  'gemini-3.1-flash-lite': 'gemini-3.1-flash-lite',
  'gemini-3.1-pro-preview': 'gemini-3.1-pro',
  'gemini-3.1-pro-preview-customtools': 'google-gemini-gemini-3-1-pro-preview-customtools',
  'gemini-3.5-flash': 'gemini-3.5-flash',
  'gemini-3.5-flash-lite': 'gemini-3.5-flash-lite',
  'gemini-3.6-flash': 'gemini-3.6-flash',
  'gemini-3.7-flash': 'gemini-3.7-flash',
  'gemini-3.8-flash': 'gemini-3.8-flash',
  'gemini-4-argon': 'gemini-4-argon',
  'gemini-4-carbon': 'gemini-4-carbon',
  'gemini-4-hydrogen': 'gemini-4-hydrogen',
  'gemini-4-neon': 'gemini-4-neon',
  'glm-5-turbo': 'z-ai-glm-5-turbo',
  'glm-5.2': 'glm-5.2',
  'glm-5.3': 'glm-5.3',
  'glm-5.3-flash': 'glm-5.3-flash',
  'glm-5.3-flashx': 'z-ai-glm-5-3-flashx',
  'glm-5.3-prime': 'z-ai-glm-5-3-prime',
  'gpt-5.6-luna': 'gpt-5.6-luna',
  'gpt-5.6-sol': 'gpt-5.6-sol',
  'gpt-5.6-terra': 'gpt-5.6-terra',
  'gpt-6-astra': 'openai-gpt-6-astra',
  'gpt-6-luna': 'openai-gpt-6-luna',
  'gpt-6-sol': 'openai-gpt-6-sol',
  'gpt-6.1-sol': 'openai-gpt-6-1-sol',
  'gpt-6.1-terra': 'gpt-6.1-terra',
  'gpt-6.2-astra': 'gpt-6.2-astra',
  'gpt-6.2-sol': 'gpt-6.2-sol',
  'grok-4.5': 'grok-4.5',
  'grok-4.6': 'grok-4.6',
  'grok-4.7': 'grok-4.7',
  'kimi-k2.6': 'kimi-k2.6',
  'kimi-k2.7-code': 'kimi-k2.7-code',
  'kimi-k3': 'kimi-k3',
  'kimi-k3.1-pro': 'moonshotai-kimi-k3-1-pro',
};

/** 58 mapped models on 2026-12-08, all with at least one kept group. */
export const MIN_BEILUO_PRICES = 50;

const SKIP_GROUP = /蒸馏|可蒸|可破|破解|大客户|客服|生图/;

interface BeiluoRow {
  model_name?: unknown;
  group_name?: unknown;
  enabled?: unknown;
  input_price?: unknown;
  output_price?: unknown;
  cache_input_price?: unknown;
  cache_create_price?: unknown;
  cache_create_price_1h?: unknown;
}

interface BeiluoPayload {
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
  group: string;
  sourceName: string;
  slug: string;
  input: number;
  output: number;
  cachedInput: number | null;
  cacheCreate: number | null;
  cacheCreate1h: number | null;
}

export interface ParsedBeiluoCatalog {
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

/** Lower is a better headline class. Promo names only win when nothing else exists. */
export function beiluoHeadlineRank(group: string): number {
  if (/正价/.test(group) && !/特价/.test(group)) return 0;
  if (group.includes('企业版')) return 1;
  if (/官key|官转/.test(group) && !/兜底|特价|福利|特惠/.test(group)) return 2;
  if (/福利|特价|特惠|砸盘|价格战/.test(group)) return 4;
  return 3;
}

function pickHeadline(candidates: Candidate[]): Candidate {
  return [...candidates].sort((a, b) => {
    const rank = beiluoHeadlineRank(a.group) - beiluoHeadlineRank(b.group);
    if (rank !== 0) return rank;
    const price = (b.input + b.output) - (a.input + a.output);
    if (Math.abs(price) > 1e-9) return price;
    return a.group.localeCompare(b.group, 'zh');
  })[0];
}

function usableCache(input: number, cached: number | null): number | undefined {
  if (cached === null || cached < 0 || cached > input) return undefined;
  return cached;
}

function buildNotes(headline: Candidate, alternatives: Candidate[], updatedAt?: string): string {
  const parts = [
    `北洛API ${headline.group} selected as the stable self-service headline (CNY per 1M)`,
  ];
  const others = alternatives.filter(candidate => candidate.group !== headline.group);
  if (others.length > 0) {
    const unique = new Map<string, Candidate>();
    for (const candidate of others) unique.set(candidate.group, candidate);
    parts.push(`other public groups: ${[...unique.values()].map(candidate => `${candidate.group} ¥${money(candidate.input)}/¥${money(candidate.output)} per 1M`).join(', ')}`);
  }
  if (updatedAt) parts.push(`source updated_at ${updatedAt}`);
  parts.push(BEILUO_DOCS);
  return parts.join('; ');
}

export function parseBeiluoPayload(payload: BeiluoPayload): ParsedBeiluoCatalog {
  if (!payload || typeof payload !== 'object') throw new Error('pricing payload was not an object');
  if (payload.success !== true) throw new Error('pricing endpoint returned success!=true');
  if (typeof payload.schema_version !== 'string' || !payload.schema_version.startsWith('1.')) {
    throw new Error(`unexpected schema_version ${String(payload.schema_version ?? '(missing)')}`);
  }
  const data = payload.data;
  if (!data || !Array.isArray(data.models)) throw new Error('pricing endpoint returned no data.models array');
  if (data.currency !== 'CNY') throw new Error(`unexpected currency ${String(data.currency ?? '(missing)')} — expected CNY`);
  if (data.price_unit !== 'per_1m_tokens') {
    throw new Error(`unexpected price_unit ${String(data.price_unit ?? '(missing)')} — expected per_1m_tokens`);
  }
  const updatedAt = typeof data.updated_at === 'string' ? data.updated_at : undefined;
  const errors: string[] = [];
  const skipped: string[] = [];
  const bySlug = new Map<string, Candidate[]>();

  for (const row of data.models as BeiluoRow[]) {
    const sourceName = typeof row.model_name === 'string' ? row.model_name.trim() : '';
    const group = typeof row.group_name === 'string' ? row.group_name.trim() : '';
    if (!sourceName || !group) {
      errors.push('row missing model_name or group_name');
      continue;
    }
    if (SKIP_GROUP.test(group)) {
      skipped.push(`${sourceName}/${group}: not a public self-service text tier`);
      continue;
    }
    if (row.enabled !== true) {
      skipped.push(`${sourceName}/${group}: disabled`);
      continue;
    }
    const slug = BEILUO_MODEL_SLUGS[sourceName];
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
      errors.push(`${sourceName}/${group}: price out of range ¥${input}/¥${output}`);
      continue;
    }
    if (output < input) {
      errors.push(`${sourceName}/${group}: output < input ¥${output} < ¥${input}`);
      continue;
    }
    const list = bySlug.get(slug) ?? [];
    list.push({
      group, sourceName, slug, input, output,
      cachedInput: asPrice(row.cache_input_price),
      cacheCreate: asPrice(row.cache_create_price),
      cacheCreate1h: asPrice(row.cache_create_price_1h),
    });
    bySlug.set(slug, list);
  }

  const prices: ScrapedPrice[] = [];
  const variants: ScrapedPriceVariant[] = [];
  for (const candidates of bySlug.values()) {
    const headline = pickHeadline(candidates);
    prices.push({
      modelName: headline.slug,
      modelSlug: headline.slug,
      inputPricePer1M: headline.input,
      outputPricePer1M: headline.output,
      cachedInputPricePer1M: usableCache(headline.input, headline.cachedInput),
      isAvailable: true,
      currency: 'CNY',
      notes: buildNotes(headline, candidates, updatedAt),
    });
    const seenGroups = new Set<string>();
    for (const candidate of candidates) {
      if (seenGroups.has(candidate.group)) continue;
      seenGroups.add(candidate.group);
      const isHeadline = candidate.group === headline.group;
      variants.push({
        modelName: candidate.slug,
        modelSlug: candidate.slug,
        variantKey: candidate.group,
        variantName: candidate.group,
        variantKind: 'service_group',
        sourceGroupKey: candidate.group,
        sourceGroupName: candidate.group,
        sourceUpdatedAt: updatedAt,
        sourceUrl: BEILUO_PRICING_API,
        inputPricePer1M: candidate.input,
        outputPricePer1M: candidate.output,
        cachedInputPricePer1M: usableCache(candidate.input, candidate.cachedInput),
        cacheCreatePricePer1M: candidate.cacheCreate !== null && candidate.cacheCreate >= 0 ? candidate.cacheCreate : undefined,
        currency: 'CNY',
        priceUnit: 'per_1m_tokens',
        isAvailable: true,
        isPublic: true,
        isSelfService: true,
        isPartnerOnly: false,
        isHeadline,
        headlineRank: beiluoHeadlineRank(candidate.group),
        headlineReason: isHeadline
          ? 'Regular/enterprise or official-key group preferred over 福利/特价/蒸馏. Inside one class the fuller published rate is the headline.'
          : undefined,
        constraints: { cache_create_price_1h: candidate.cacheCreate1h, source_model_name: candidate.sourceName },
        notes: candidate.group,
      });
    }
  }

  return { prices, variants, errors, skipped };
}

export async function scrapeBeiluoDynamic(): Promise<ScraperResult> {
  const startTime = Date.now();
  try {
    console.log('🔄 Fetching Beiluo pricing...');
    const response = await fetch(BEILUO_PRICING_API, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'aiplans.dev pricing scraper (+https://aiplans.dev)',
      },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    const payload = await response.json() as BeiluoPayload;
    const parsed = parseBeiluoPayload(payload);
    const errors = [...parsed.errors];
    if (parsed.prices.length < MIN_BEILUO_PRICES) {
      errors.push(`only ${parsed.prices.length} mapped prices (minimum ${MIN_BEILUO_PRICES}) — catalog or mapping changed`);
    }
    console.log(`✅ Beiluo scrape completed in ${Date.now() - startTime}ms`);
    console.log(`   - Models priced: ${parsed.prices.length}`);
    console.log(`   - Rows skipped: ${parsed.skipped.length}`);
    console.log(`   - Errors: ${errors.length}`);
    return {
      source: 'Beiluo',
      success: errors.length === 0 && parsed.prices.length > 0,
      prices: parsed.prices,
      variants: parsed.variants,
      errors: errors.length > 0 ? errors : undefined,
    };
  } catch (error) {
    console.error('❌ Beiluo scrape failed:', error);
    return { source: 'Beiluo', success: false, prices: [], errors: [String(error)] };
  }
}

if (require.main === module) {
  void runScraperCli(scrapeBeiluoDynamic, result => {
    console.log(JSON.stringify({
      source: result.source,
      success: result.success,
      errors: result.errors,
      count: result.prices.length,
      groups: result.prices.slice(0, 6).map(price => price.notes),
    }, null, 2));
  });
}
