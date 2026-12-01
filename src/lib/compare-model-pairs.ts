import { estimateApiCost, pricePerMillion, type ApiUsage } from './api-cost-calculator';
import { benchmarkKey, isArenaBenchmark, sortBenchmarks, type ModelBenchmarkScore } from './benchmarks';
import { usd } from './channel-price-utils';
import { formatPrice, type CurrencyCode, type PriceUnit } from './currency';
import { isDuplicateModelSlug, JUNK_MODEL_SLUGS } from './duplicate-model-slugs';
import { selectLatestVendorModels, selectVendorLeaders } from './flagship-models';
import { isGluedModelSlug } from './glued-model-slug';
import type { ChannelPrice, GroupedProduct } from './grouped-products';
import { isPrimaryModelVariant, modelFreshnessTime } from './model-freshness';
import { formatModelName } from './model-names';
import type { Locale } from './seo';
import { deriveProviderRegions, sourcedChinaAccess } from './supported-regions';

export const COMPARE_PAIR_SEPARATOR = '-vs-';
export const DEFAULT_WHITELIST_MAX_PAIRS = 50;
export const DEFAULT_WHITELIST_POOL_SIZE = 12;
const FRESHNESS_EPOCH_MS = Date.UTC(2024, 0, 1);

export interface ParsedComparePair {
  left: string;
  right: string;
  ordered: [string, string];
  canonicalPair: string;
  isCanonicalOrder: boolean;
}

export interface ModelComparisonPair {
  pairSlug: string;
  slugA: string;
  slugB: string;
  modelA: GroupedProduct;
  modelB: GroupedProduct;
  intentScore: number;
  isCrossVendor: boolean;
  isFlagshipPair: boolean;
}

export interface ChinaAccessSummary {
  sourcedChinaChannels: ChannelPrice[];
  chinaRegionChannels: ChannelPrice[];
  /** Deduplicated union of sourced CN channels and China-region standard channels. */
  directChannels: ChannelPrice[];
  hasDirectAccess: boolean;
  hasOfficialChinaAccess: boolean;
  supportsCnyBilling: boolean;
  label: string;
  detail: string;
}

export interface ModelComparisonSide {
  product: GroupedProduct;
  displayName: string;
  vendorName: string;
  officialChannel: ChannelPrice | null;
  /** Lowest-priced standard PAID channel (falls back to a free channel only if zero paid channels exist). */
  cheapestChannel: ChannelPrice | null;
  cheapestAggregatorChannel: ChannelPrice | null;
  freeChannels: ChannelPrice[];
  freeChannelCount: number;
  officialInputUsd: number | null;
  officialOutputUsd: number | null;
  cheapestInputUsd: number | null;
  cheapestOutputUsd: number | null;
  officialVsCheapestSavingsPct: number | null;
  channelCount: number;
  sortedChannels: ChannelPrice[];
  chinaAccess: ChinaAccessSummary;
  arenaScore: number | null;
  contextWindow: number | null;
}

export interface UsageTierSpec {
  id: '1m' | '10m' | '100m';
  totalTokens: number;
  inputTokens: number;
  outputTokens: number;
  label: { en: string; zh: string };
  tokensLabel: { en: string; zh: string };
}

/**
 * 3 standard monthly workload tiers (1M / 10M / 100M total tokens, 80% input / 20% output).
 */
export const COMPARE_USAGE_TIERS: readonly UsageTierSpec[] = [
  {
    id: '1m',
    totalTokens: 1_000_000,
    inputTokens: 800_000,
    outputTokens: 200_000,
    label: { en: '1M tokens / mo', zh: '1M tokens / 月（轻度）' },
    tokensLabel: { en: '800K in + 200K out', zh: '800K 输入 + 200K 输出' },
  },
  {
    id: '10m',
    totalTokens: 10_000_000,
    inputTokens: 8_000_000,
    outputTokens: 2_000_000,
    label: { en: '10M tokens / mo', zh: '10M tokens / 月（中型）' },
    tokensLabel: { en: '8M in + 2M out', zh: '8M 输入 + 2M 输出' },
  },
  {
    id: '100m',
    totalTokens: 100_000_000,
    inputTokens: 80_000_000,
    outputTokens: 20_000_000,
    label: { en: '100M tokens / mo', zh: '100M tokens / 月（生产）' },
    tokensLabel: { en: '80M in + 20M out', zh: '80M 输入 + 20M 输出' },
  },
] as const;

export interface UsageTierComparison {
  tier: UsageTierSpec;
  modelACheapestUsd: number | null;
  modelBCheapestUsd: number | null;
  cheapestDiffUsd: number | null;
  cheapestDiffPct: number | null;
  cheapestWinner: 'a' | 'b' | 'tie' | null;
  modelAOfficialUsd: number | null;
  modelBOfficialUsd: number | null;
  officialDiffUsd: number | null;
}

export interface SharedBenchmarkComparison {
  benchmark: ModelBenchmarkScore;
  scoreA: ModelBenchmarkScore;
  scoreB: ModelBenchmarkScore;
  winner: 'a' | 'b' | 'tie';
}

export interface PairFaqItem {
  question: string;
  answer: string;
}

export interface ModelPairComparison {
  canonicalPair: string;
  sideA: ModelComparisonSide;
  sideB: ModelComparisonSide;
  cheapestInputDiff: { cheaper: 'a' | 'b' | 'tie' | null; savingsPct: number | null };
  officialInputDiff: { cheaper: 'a' | 'b' | 'tie' | null; savingsPct: number | null };
  arenaDiff: { winner: 'a' | 'b' | 'tie' | null; delta: number | null };
  contextDiff: { winner: 'a' | 'b' | 'tie' | null };
  usageTiers: UsageTierComparison[];
  sharedBenchmarks: SharedBenchmarkComparison[];
  verdict: {
    headline: string;
    summary: string;
    priceWinnerLabel: string;
    performanceWinnerLabel: string;
    contextWinnerLabel: string;
    chinaAccessWinnerLabel: string;
  };
  faqs: PairFaqItem[];
}

function compareSlugOrder(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function isValidSlugPart(slug: string): boolean {
  if (!slug || slug.length > 90) return false;
  if (/\s|\//.test(slug)) return false;
  if (isGluedModelSlug(slug)) return false;
  return true;
}

/** Standard non-variant channel rows only (excludes mini / nano / batch merged into a card). */
export function standardChannels(product: GroupedProduct): ChannelPrice[] {
  return product.versions.filter((cp) => !cp.variant?.length);
}

/** Only token-metered units (`per_1m_tokens` / `per_1k_tokens` / omitted) are valid for per-1M token comparisons. */
export function isTokenPriceUnit(unit: string | null | undefined): boolean {
  return unit == null || unit === 'per_1m_tokens' || unit === 'per_1k_tokens';
}

/** Normalise a channel token rate to per-1M tokens in its native currency (multiplying `per_1k_tokens` by 1000). */
export function normalizedPricePer1M(
  price: number | null | undefined,
  unit: string | null | undefined,
): number | null {
  if (price == null || !isTokenPriceUnit(unit)) return null;
  const numeric = Number(price);
  if (!Number.isFinite(numeric) || numeric < 0) return null;
  return pricePerMillion(numeric, (unit || 'per_1m_tokens') as PriceUnit);
}

export function channelInputPer1M(channel: ChannelPrice): number | null {
  return normalizedPricePer1M(channel.input_price_per_1m, channel.price_unit);
}

export function channelOutputPer1M(channel: ChannelPrice): number | null {
  return normalizedPricePer1M(channel.output_price_per_1m, channel.price_unit);
}

export function channelInputUsdPer1M(channel: ChannelPrice): number | null {
  const per1m = channelInputPer1M(channel);
  return per1m == null ? null : usd(per1m, channel.currency || 'USD');
}

export function channelOutputUsdPer1M(channel: ChannelPrice): number | null {
  const per1m = channelOutputPer1M(channel);
  return per1m == null ? null : usd(per1m, channel.currency || 'USD');
}

export function isZeroPricedChannel(channel: ChannelPrice): boolean {
  const input = channelInputPer1M(channel);
  const output = channelOutputPer1M(channel);
  return input === 0 && output === 0;
}

/** Deterministic alphabetical pair slug: `<slugA>-vs-<slugB>` where slugA < slugB. */
export function canonicalComparePairSlug(slugA: string, slugB: string): string {
  const a = slugA.trim();
  const b = slugB.trim();
  const [first, second] = compareSlugOrder(a, b) <= 0 ? [a, b] : [b, a];
  return `${first}${COMPARE_PAIR_SEPARATOR}${second}`;
}

/**
 * Parse `<left>-vs-<right>` into two model slugs and report whether the raw input
 * is already in exact canonical order (including no extraneous whitespace).
 */
export function parseComparePairSlug(
  rawPair: string,
  knownSlugs?: ReadonlySet<string>,
): ParsedComparePair | null {
  const pair = rawPair.trim();
  if (!pair || !pair.includes(COMPARE_PAIR_SEPARATOR)) return null;

  const indices: number[] = [];
  let searchFrom = 0;
  while (searchFrom < pair.length) {
    const idx = pair.indexOf(COMPARE_PAIR_SEPARATOR, searchFrom);
    if (idx === -1) break;
    indices.push(idx);
    searchFrom = idx + COMPARE_PAIR_SEPARATOR.length;
  }

  let left: string | null = null;
  let right: string | null = null;

  if (knownSlugs && knownSlugs.size > 0) {
    for (const idx of indices) {
      const candidateLeft = pair.slice(0, idx);
      const candidateRight = pair.slice(idx + COMPARE_PAIR_SEPARATOR.length);
      if (knownSlugs.has(candidateLeft) && knownSlugs.has(candidateRight)) {
        left = candidateLeft;
        right = candidateRight;
        break;
      }
    }
  }

  if (left == null || right == null) {
    if (indices.length !== 1) return null;
    left = pair.slice(0, indices[0]);
    right = pair.slice(indices[0] + COMPARE_PAIR_SEPARATOR.length);
  }

  if (!isValidSlugPart(left) || !isValidSlugPart(right) || left === right) {
    return null;
  }

  const ordered: [string, string] = compareSlugOrder(left, right) < 0 ? [left, right] : [right, left];
  const canonicalPair = `${ordered[0]}${COMPARE_PAIR_SEPARATOR}${ordered[1]}`;
  return {
    left,
    right,
    ordered,
    canonicalPair,
    isCanonicalOrder: rawPair === canonicalPair,
  };
}

export function hasUsableTokenPrice(channel: ChannelPrice): boolean {
  return channelInputPer1M(channel) != null && channelOutputPer1M(channel) != null;
}

/**
 * True when a model is a canonical, non-duplicate, non-junk primary text LLM
 * with at least one standard PAID token-priced channel (prevents thin/duplicate pages).
 */
export function isEligibleComparisonModel(product: GroupedProduct): boolean {
  const slug = product.slug.toLowerCase();
  if (!isPrimaryModelVariant(slug) || slug.startsWith('~')) return false;
  if (isDuplicateModelSlug(product.slug) || JUNK_MODEL_SLUGS.has(product.slug)) return false;
  if (product.modelCategory && product.modelCategory !== 'text') return false;
  if (/(?:^|-)(?:audio|image|realtime|transcribe|tts|embedding|rerank|ocr|search|latest|er|rosalind)(?:-|$)/.test(slug)) {
    return false;
  }
  return standardChannels(product).some((cp) => hasUsableTokenPrice(cp) && !isZeroPricedChannel(cp));
}

function vendorKeyOf(product: GroupedProduct): string {
  const raw = (product.providers?.slug || product.providers?.name || product.slug.split('-')[0] || 'other')
    .trim()
    .toLowerCase();
  if (/openai|gpt/.test(raw)) return 'openai';
  if (/anthropic|claude/.test(raw)) return 'anthropic';
  if (/google|gemini/.test(raw)) return 'google';
  if (/xai|x\.ai|grok/.test(raw)) return 'xai';
  if (/deepseek/.test(raw)) return 'deepseek';
  if (/zhipu|chatglm|glm|bigmodel|智谱|\bz-?ai\b/.test(raw)) return 'zhipu';
  if (/moonshot|kimi|月之暗面/.test(raw)) return 'moonshot';
  if (/qwen|aliyun|dashscope|阿里/.test(raw)) return 'qwen';
  if (/minimax/.test(raw)) return 'minimax';
  return raw;
}

function isOfficialChannel(cp: ChannelPrice): boolean {
  const type = cp.providers?.type;
  return type === 'official' || type === 'producer';
}

function hasChinaFriendlyChannel(product: GroupedProduct): boolean {
  return standardChannels(product).some((cp) => {
    const evidence = deriveProviderRegions(cp.providers);
    return sourcedChinaAccess(evidence) === true || cp.providers.region === 'china';
  });
}

function modelQualityRank(product: GroupedProduct): number {
  const std = standardChannels(product).filter(hasUsableTokenPrice);
  const arena = product.benchmark_arena_elo != null ? product.benchmark_arena_elo * 2 : 0;
  const channels = Math.min(std.length, 12) * 3;
  const hasOfficial = std.some(isOfficialChannel) ? 15 : 0;
  const freshnessMs = modelFreshnessTime(product);
  const daysSinceEpoch = freshnessMs > FRESHNESS_EPOCH_MS
    ? (freshnessMs - FRESHNESS_EPOCH_MS) / 86_400_000
    : 0;
  // Linearly scales across 2024–2027 (0 to 20 pts, ~0.5 pt per month) so newer releases rank meaningfully higher.
  const freshnessBonus = Math.min(20, Math.max(0, daysSinceEpoch / 60));
  return arena + channels + hasOfficial + freshnessBonus;
}

/**
 * Generate a curated, deterministic whitelist of ~40–60 high-intent model pairs
 * (default maxPairs = 50 => 100 bilingual pages) from flagship and peer mainstream
 * models with standard paid pricing data, preventing thin content.
 */
export function generateWhitelistModelPairs(
  products: GroupedProduct[],
  options?: { maxPairs?: number; poolSize?: number },
): ModelComparisonPair[] {
  const maxPairs = Math.max(1, options?.maxPairs ?? DEFAULT_WHITELIST_MAX_PAIRS);
  const poolSize = Math.max(2, options?.poolSize ?? DEFAULT_WHITELIST_POOL_SIZE);

  const eligible = products.filter(isEligibleComparisonModel);
  if (eligible.length < 2) return [];

  const leaderSlugs = new Set<string>();
  const pool: GroupedProduct[] = [];
  const addedSlugs = new Set<string>();
  const vendorCounts = new Map<string, number>();

  const tryAdd = (product: GroupedProduct, maxPerVendor: number) => {
    if (addedSlugs.has(product.slug) || pool.length >= poolSize) return;
    const vKey = vendorKeyOf(product);
    const count = vendorCounts.get(vKey) ?? 0;
    if (count >= maxPerVendor) return;
    addedSlugs.add(product.slug);
    vendorCounts.set(vKey, count + 1);
    pool.push(product);
  };

  // 1. Flagship / Arena leaders per major vendor
  for (const leader of selectVendorLeaders(eligible)) {
    leaderSlugs.add(leader.product.slug);
    tryAdd(leader.product, 2);
  }

  // 2. Latest general-purpose model per major vendor
  for (const latest of selectLatestVendorModels(eligible)) {
    leaderSlugs.add(latest.product.slug);
    tryAdd(latest.product, 2);
  }

  // 3. Fill remaining pool slots with top-ranked peer models (max 2 per vendor first, then relax)
  const rankedRemaining = [...eligible]
    .filter((p) => !addedSlugs.has(p.slug))
    .sort((a, b) => modelQualityRank(b) - modelQualityRank(a) || compareSlugOrder(a.slug, b.slug));

  for (const candidate of rankedRemaining) {
    tryAdd(candidate, 2);
  }
  if (pool.length < poolSize) {
    for (const candidate of rankedRemaining) {
      tryAdd(candidate, 4);
    }
  }

  const pairs: ModelComparisonPair[] = [];
  for (let i = 0; i < pool.length; i++) {
    for (let j = i + 1; j < pool.length; j++) {
      const first = pool[i];
      const second = pool[j];
      const [modelA, modelB] = compareSlugOrder(first.slug, second.slug) < 0 ? [first, second] : [second, first];
      const pairSlug = `${modelA.slug}${COMPARE_PAIR_SEPARATOR}${modelB.slug}`;
      const isCrossVendor = vendorKeyOf(modelA) !== vendorKeyOf(modelB);
      const isFlagshipPair = leaderSlugs.has(modelA.slug) && leaderSlugs.has(modelB.slug);

      let intentScore = 0;
      if (isFlagshipPair) intentScore += 100;
      else if (leaderSlugs.has(modelA.slug) || leaderSlugs.has(modelB.slug)) intentScore += 45;

      intentScore += isCrossVendor ? 40 : 15;

      if (modelA.benchmark_arena_elo != null && modelB.benchmark_arena_elo != null) {
        intentScore += 20 + (modelA.benchmark_arena_elo + modelB.benchmark_arena_elo) / 20;
      } else if (modelA.benchmark_arena_elo != null || modelB.benchmark_arena_elo != null) {
        intentScore += 8;
      }

      const stdCount = standardChannels(modelA).length + standardChannels(modelB).length;
      intentScore += Math.min(20, stdCount);
      if (hasChinaFriendlyChannel(modelA) || hasChinaFriendlyChannel(modelB)) {
        intentScore += 10;
      }

      pairs.push({
        pairSlug,
        slugA: modelA.slug,
        slugB: modelB.slug,
        modelA,
        modelB,
        intentScore: Math.round(intentScore * 100) / 100,
        isCrossVendor,
        isFlagshipPair,
      });
    }
  }

  return pairs
    .sort((a, b) => b.intentScore - a.intentScore || compareSlugOrder(a.pairSlug, b.pairSlug))
    .slice(0, maxPairs);
}

/**
 * Find related canonical comparison pairs for a given model slug.
 * Defaults to `whitelistOnly = true` so internal links only point crawlers at
 * indexed whitelisted comparison pages instead of fabricating non-whitelisted pairs.
 */
export function getRelatedPairsForModel(
  modelSlug: string,
  products: GroupedProduct[],
  options?: { limit?: number; whitelistPairs?: ModelComparisonPair[]; whitelistOnly?: boolean },
): ModelComparisonPair[] {
  const limit = Math.max(1, options?.limit ?? 6);
  const whitelistOnly = options?.whitelistOnly ?? true;
  const whitelist = options?.whitelistPairs ?? generateWhitelistModelPairs(products);
  const direct = whitelist.filter((pair) => pair.slugA === modelSlug || pair.slugB === modelSlug);
  if (whitelistOnly || direct.length >= limit) {
    return direct.slice(0, limit);
  }

  const current = products.find((p) => p.slug === modelSlug);
  if (!current || !isEligibleComparisonModel(current)) {
    return direct.slice(0, limit);
  }

  const seen = new Set(direct.map((pair) => pair.pairSlug));
  const fallbackTargets = [
    ...selectVendorLeaders(products.filter(isEligibleComparisonModel)).map((l) => l.product),
    ...products.filter(isEligibleComparisonModel).sort((a, b) => modelQualityRank(b) - modelQualityRank(a)),
  ];

  const results = [...direct];
  for (const other of fallbackTargets) {
    if (results.length >= limit) break;
    if (other.slug === current.slug) continue;
    const [modelA, modelB] = compareSlugOrder(current.slug, other.slug) < 0 ? [current, other] : [other, current];
    const pairSlug = `${modelA.slug}${COMPARE_PAIR_SEPARATOR}${modelB.slug}`;
    if (seen.has(pairSlug)) continue;
    seen.add(pairSlug);
    results.push({
      pairSlug,
      slugA: modelA.slug,
      slugB: modelB.slug,
      modelA,
      modelB,
      intentScore: 10,
      isCrossVendor: vendorKeyOf(modelA) !== vendorKeyOf(modelB),
      isFlagshipPair: false,
    });
  }

  return results;
}

function cheapestPricedChannel(
  channels: ChannelPrice[],
  options: { officialOnly?: boolean; nonOfficialOnly?: boolean; paidOnly?: boolean } = {},
): ChannelPrice | null {
  let best: ChannelPrice | null = null;
  let bestUsd = Infinity;
  for (const cp of channels) {
    if (options.officialOnly && !isOfficialChannel(cp)) continue;
    if (options.nonOfficialOnly && isOfficialChannel(cp)) continue;
    if (!hasUsableTokenPrice(cp)) continue;
    if (options.paidOnly && isZeroPricedChannel(cp)) continue;
    const inUsd = channelInputUsdPer1M(cp);
    if (inUsd != null && inUsd < bestUsd) {
      bestUsd = inUsd;
      best = cp;
    }
  }
  return best;
}

function sortStandardChannels(channels: ChannelPrice[]): ChannelPrice[] {
  return [...channels].sort((a, b) => {
    const aFree = hasUsableTokenPrice(a) && isZeroPricedChannel(a);
    const bFree = hasUsableTokenPrice(b) && isZeroPricedChannel(b);
    // Keep paid channels ahead of zero-priced rate-limited free tiers for clean price ranking
    if (aFree !== bFree) return aFree ? 1 : -1;
    const aUsd = channelInputUsdPer1M(a) ?? Infinity;
    const bUsd = channelInputUsdPer1M(b) ?? Infinity;
    return aUsd - bUsd || (a.providers?.name || '').localeCompare(b.providers?.name || '');
  });
}

function computeSavingsPct(cheaperUsd: number | null, higherUsd: number | null): number | null {
  if (cheaperUsd == null || higherUsd == null || higherUsd <= 0) return null;
  if (cheaperUsd >= higherUsd) return 0;
  return Math.round(((higherUsd - cheaperUsd) / higherUsd) * 1000) / 10;
}

function buildChinaAccess(channels: ChannelPrice[], locale: Locale): ChinaAccessSummary {
  const isZh = locale === 'zh';
  const sourcedChinaChannels = channels.filter(
    (cp) => sourcedChinaAccess(deriveProviderRegions(cp.providers)) === true,
  );
  const chinaRegionChannels = channels.filter((cp) => cp.providers?.region === 'china');
  const directById = new Map<number, ChannelPrice>();
  for (const cp of [...sourcedChinaChannels, ...chinaRegionChannels]) {
    directById.set(cp.id, cp);
  }
  const directChannels = Array.from(directById.values());
  const hasDirectAccess = directChannels.length > 0;
  const hasOfficialChinaAccess = directChannels.some(isOfficialChannel);
  const supportsCnyBilling = channels.some(
    (cp) => cp.currency === 'CNY' || cp.providers?.region === 'china',
  );

  let label: string;
  let detail: string;

  if (hasDirectAccess) {
    label = isZh
      ? `可用（${directChannels.length} 个直连/国内渠道）`
      : `Available (${directChannels.length} CN/direct channels)`;
    if (isZh) {
      const parts = [
        hasOfficialChinaAccess ? '官方渠道支持中国大陆直连' : '可通过国内或支持 CN 的聚合渠道直连',
        supportsCnyBilling ? '支持人民币（CNY）计费渠道' : '按美元计费渠道为主',
      ];
      detail = `${parts.join('，')}。`;
    } else {
      const parts = [
        hasOfficialChinaAccess
          ? 'Official channel supports Mainland China access'
          : 'Accessible via China-region or CN-supported channels',
        supportsCnyBilling ? 'CNY billing channels available' : 'Primarily USD-billed channels',
      ];
      detail = `${parts.join('; ')}.`;
    }
  } else {
    label = isZh ? '仅国际渠道（无已核验国内直连）' : 'Global channels only';
    detail = isZh
      ? '当前收录渠道均位于国际区，未核验到中国大陆官方直连与人民币结算通道。'
      : 'Tracked channels are global-only with no verified Mainland China direct endpoint or CNY billing.';
  }

  return {
    sourcedChinaChannels,
    chinaRegionChannels,
    directChannels,
    hasDirectAccess,
    hasOfficialChinaAccess,
    supportsCnyBilling,
    label,
    detail,
  };
}

function buildSide(product: GroupedProduct, locale: Locale): ModelComparisonSide {
  const std = standardChannels(product).filter(hasUsableTokenPrice);
  const sortedChannels = sortStandardChannels(std);
  const freeChannels = sortedChannels.filter(isZeroPricedChannel);

  const officialChannel =
    cheapestPricedChannel(sortedChannels, { officialOnly: true, paidOnly: true })
    ?? cheapestPricedChannel(sortedChannels, { officialOnly: true });
  const cheapestChannel =
    cheapestPricedChannel(sortedChannels, { paidOnly: true })
    ?? freeChannels[0]
    ?? null;
  const cheapestAggregatorChannel = cheapestPricedChannel(sortedChannels, {
    nonOfficialOnly: true,
    paidOnly: true,
  });

  const officialInputUsd = officialChannel ? channelInputUsdPer1M(officialChannel) : null;
  const officialOutputUsd = officialChannel ? channelOutputUsdPer1M(officialChannel) : null;
  const cheapestInputUsd = cheapestChannel ? channelInputUsdPer1M(cheapestChannel) : null;
  const cheapestOutputUsd = cheapestChannel ? channelOutputUsdPer1M(cheapestChannel) : null;

  // Never report "-100% vs official" from a zero-priced rate-limited free tier.
  const cheapestIsFree = cheapestChannel ? isZeroPricedChannel(cheapestChannel) : false;
  const officialVsCheapestSavingsPct =
    !cheapestIsFree && officialChannel && cheapestChannel && officialChannel.id !== cheapestChannel.id
      ? computeSavingsPct(cheapestInputUsd, officialInputUsd)
      : officialChannel && !cheapestIsFree
        ? 0
        : null;

  return {
    product,
    displayName: formatModelName(product.name),
    vendorName: product.providers?.name || 'Unknown',
    officialChannel,
    cheapestChannel,
    cheapestAggregatorChannel,
    freeChannels,
    freeChannelCount: freeChannels.length,
    officialInputUsd,
    officialOutputUsd,
    cheapestInputUsd,
    cheapestOutputUsd,
    officialVsCheapestSavingsPct,
    channelCount: sortedChannels.length,
    sortedChannels,
    chinaAccess: buildChinaAccess(sortedChannels, locale),
    arenaScore: product.benchmark_arena_elo ?? null,
    contextWindow: product.context_window && product.context_window > 0 ? product.context_window : null,
  };
}

function comparePricePair(aUsd: number | null, bUsd: number | null): {
  cheaper: 'a' | 'b' | 'tie' | null;
  savingsPct: number | null;
} {
  if (aUsd == null || bUsd == null) return { cheaper: null, savingsPct: null };
  if (Math.abs(aUsd - bUsd) < 1e-9) return { cheaper: 'tie', savingsPct: 0 };
  if (aUsd < bUsd) {
    return { cheaper: 'a', savingsPct: computeSavingsPct(aUsd, bUsd) };
  }
  return { cheaper: 'b', savingsPct: computeSavingsPct(bUsd, aUsd) };
}

function tierMonthlyCostUsd(channel: ChannelPrice | null, tier: UsageTierSpec): number | null {
  if (!channel || !hasUsableTokenPrice(channel)) return null;
  const usage: ApiUsage = {
    period: 'month',
    requests: 1,
    inputTokensPerRequest: tier.inputTokens,
    outputTokensPerRequest: tier.outputTokens,
    cacheHitRate: 0,
    batchRate: 0,
  };
  return estimateApiCost(usage, {
    id: channel.id,
    input_price_per_1m: Number(channel.input_price_per_1m),
    output_price_per_1m: Number(channel.output_price_per_1m),
    cached_input_price_per_1m: channel.cached_input_price_per_1m,
    currency: channel.currency || 'USD',
    price_unit: (channel.price_unit || 'per_1m_tokens') as PriceUnit,
  }).monthlyCostUsd;
}

function formatUsdShort(value: number | null, locale: Locale): string {
  if (value == null) return '—';
  if (value < 0.01 && value > 0) {
    return `$${value.toFixed(4)}`;
  }
  return formatPrice(value, 'USD' as CurrencyCode, locale);
}

function formatContextShort(ctx: number | null, locale: Locale): string {
  if (!ctx || ctx <= 0) return '—';
  if (ctx >= 1_000_000) {
    return `${(ctx / 1_000_000).toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US', { maximumFractionDigits: 1 })}M`;
  }
  return `${Math.round(ctx / 1000).toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US')}K`;
}

/**
 * Build the complete factual comparison payload for two models (standard paid
 * prices, savings, 3-tier monthly cost estimates, shared benchmarks, China
 * access, TL;DR verdict, and 4 data-driven FAQs in en/zh).
 */
export function buildModelPairComparison(
  modelA: GroupedProduct,
  modelB: GroupedProduct,
  locale: Locale,
): ModelPairComparison {
  const isZh = locale === 'zh';
  const canonicalPair = canonicalComparePairSlug(modelA.slug, modelB.slug);
  const sideA = buildSide(modelA, locale);
  const sideB = buildSide(modelB, locale);

  const cheapestInputDiff = comparePricePair(sideA.cheapestInputUsd, sideB.cheapestInputUsd);
  const officialInputDiff = comparePricePair(sideA.officialInputUsd, sideB.officialInputUsd);

  const arenaDiff: { winner: 'a' | 'b' | 'tie' | null; delta: number | null } =
    sideA.arenaScore != null && sideB.arenaScore != null
      ? Math.abs(sideA.arenaScore - sideB.arenaScore) < 1e-6
        ? { winner: 'tie', delta: 0 }
        : sideA.arenaScore > sideB.arenaScore
          ? { winner: 'a', delta: Math.round((sideA.arenaScore - sideB.arenaScore) * 10) / 10 }
          : { winner: 'b', delta: Math.round((sideB.arenaScore - sideA.arenaScore) * 10) / 10 }
      : { winner: null, delta: null };

  const contextDiff: { winner: 'a' | 'b' | 'tie' | null } =
    sideA.contextWindow != null && sideB.contextWindow != null
      ? sideA.contextWindow === sideB.contextWindow
        ? { winner: 'tie' }
        : sideA.contextWindow > sideB.contextWindow
          ? { winner: 'a' }
          : { winner: 'b' }
      : { winner: null };

  const usageTiers: UsageTierComparison[] = COMPARE_USAGE_TIERS.map((tier) => {
    const modelACheapestUsd = tierMonthlyCostUsd(sideA.cheapestChannel, tier);
    const modelBCheapestUsd = tierMonthlyCostUsd(sideB.cheapestChannel, tier);
    const modelAOfficialUsd = tierMonthlyCostUsd(sideA.officialChannel, tier);
    const modelBOfficialUsd = tierMonthlyCostUsd(sideB.officialChannel, tier);

    let cheapestWinner: 'a' | 'b' | 'tie' | null = null;
    let cheapestDiffUsd: number | null = null;
    let cheapestDiffPct: number | null = null;

    if (modelACheapestUsd != null && modelBCheapestUsd != null) {
      cheapestDiffUsd = Math.abs(modelACheapestUsd - modelBCheapestUsd);
      if (cheapestDiffUsd < 1e-6) {
        cheapestWinner = 'tie';
        cheapestDiffPct = 0;
      } else if (modelACheapestUsd < modelBCheapestUsd) {
        cheapestWinner = 'a';
        cheapestDiffPct = computeSavingsPct(modelACheapestUsd, modelBCheapestUsd);
      } else {
        cheapestWinner = 'b';
        cheapestDiffPct = computeSavingsPct(modelBCheapestUsd, modelACheapestUsd);
      }
    }

    const officialDiffUsd =
      modelAOfficialUsd != null && modelBOfficialUsd != null
        ? Math.abs(modelAOfficialUsd - modelBOfficialUsd)
        : null;

    return {
      tier,
      modelACheapestUsd,
      modelBCheapestUsd,
      cheapestDiffUsd,
      cheapestDiffPct,
      cheapestWinner,
      modelAOfficialUsd,
      modelBOfficialUsd,
      officialDiffUsd,
    };
  });

  // Shared non-arena benchmarks with identical version/task/metric (deduplicating both sides by key)
  const mapB = new Map<string, ModelBenchmarkScore>();
  for (const score of modelB.benchmarks || []) {
    const key = benchmarkKey(score);
    const existing = mapB.get(key);
    if (!existing || (score.higher_better ? score.value > existing.value : score.value < existing.value)) {
      mapB.set(key, score);
    }
  }
  const seenKeys = new Set<string>();
  const sharedRaw: SharedBenchmarkComparison[] = [];
  for (const scoreA of modelA.benchmarks || []) {
    if (isArenaBenchmark(scoreA)) continue;
    const key = benchmarkKey(scoreA);
    if (seenKeys.has(key)) continue;
    const scoreB = mapB.get(key);
    if (!scoreB) continue;
    seenKeys.add(key);
    let winner: 'a' | 'b' | 'tie' = 'tie';
    if (Math.abs(scoreA.value - scoreB.value) >= 1e-6) {
      const aWins = scoreA.higher_better ? scoreA.value > scoreB.value : scoreA.value < scoreB.value;
      winner = aWins ? 'a' : 'b';
    }
    sharedRaw.push({ benchmark: scoreA, scoreA, scoreB, winner });
  }
  const orderedKeys = new Map(
    sortBenchmarks(sharedRaw.map((item) => item.benchmark)).map((item, idx) => [benchmarkKey(item), idx]),
  );
  const sharedBenchmarks = sharedRaw.sort(
    (left, right) => (orderedKeys.get(benchmarkKey(left.benchmark)) ?? 999) - (orderedKeys.get(benchmarkKey(right.benchmark)) ?? 999),
  );

  // Verdict labels & summary (preserve tie at 10M instead of contradicting with input-only diff)
  const tier10m = usageTiers[1];
  const priceWinnerSide =
    tier10m.cheapestWinner === 'a'
      ? sideA
      : tier10m.cheapestWinner === 'b'
        ? sideB
        : tier10m.cheapestWinner === 'tie'
          ? null
          : cheapestInputDiff.cheaper === 'a'
            ? sideA
            : cheapestInputDiff.cheaper === 'b'
              ? sideB
              : null;

  const priceWinnerLabel = priceWinnerSide
    ? isZh
      ? `${priceWinnerSide.displayName}${tier10m.cheapestDiffPct ? `（低 ${tier10m.cheapestDiffPct}%）` : ''}`
      : `${priceWinnerSide.displayName}${tier10m.cheapestDiffPct ? ` (${tier10m.cheapestDiffPct}% lower)` : ''}`
    : isZh
      ? '价格持平'
      : 'Price tie';

  const performanceWinnerLabel =
    arenaDiff.winner === 'a'
      ? `${sideA.displayName} (${sideA.arenaScore}%)`
      : arenaDiff.winner === 'b'
        ? `${sideB.displayName} (${sideB.arenaScore}%)`
        : arenaDiff.winner === 'tie'
          ? (isZh ? `平手 (${sideA.arenaScore}%)` : `Tie (${sideA.arenaScore}%)`)
          : sideA.arenaScore != null
            ? `${sideA.displayName} (${sideA.arenaScore}%)`
            : sideB.arenaScore != null
              ? `${sideB.displayName} (${sideB.arenaScore}%)`
              : (isZh ? '暂无同口径 Arena 分数' : 'Arena score pending');

  const contextWinnerLabel =
    contextDiff.winner === 'a'
      ? `${sideA.displayName} (${formatContextShort(sideA.contextWindow, locale)})`
      : contextDiff.winner === 'b'
        ? `${sideB.displayName} (${formatContextShort(sideB.contextWindow, locale)})`
        : contextDiff.winner === 'tie'
          ? (isZh ? `相同 (${formatContextShort(sideA.contextWindow, locale)})` : `Same (${formatContextShort(sideA.contextWindow, locale)})`)
          : '—';

  const chinaAccessWinnerLabel =
    sideA.chinaAccess.hasDirectAccess && sideB.chinaAccess.hasDirectAccess
      ? (isZh ? '两者均支持国内/直连渠道' : 'Both have CN/direct channels')
      : sideA.chinaAccess.hasDirectAccess
        ? (isZh ? `${sideA.displayName} 更友好` : `${sideA.displayName} (CN direct)`)
        : sideB.chinaAccess.hasDirectAccess
          ? (isZh ? `${sideB.displayName} 更友好` : `${sideB.displayName} (CN direct)`)
          : (isZh ? '均以国际渠道为主' : 'Both global-only');

  const headline = priceWinnerSide
    ? isZh
      ? `${priceWinnerSide.displayName} 综合 API 成本更低${tier10m.cheapestDiffPct ? `（10M tokens 月费低 ${tier10m.cheapestDiffPct}%）` : ''}`
      : `${priceWinnerSide.displayName} costs less per 10M tokens${tier10m.cheapestDiffPct ? ` (${tier10m.cheapestDiffPct}% lower)` : ''}`
    : isZh
      ? `${sideA.displayName} 与 ${sideB.displayName} 同档用量成本持平`
      : `${sideA.displayName} and ${sideB.displayName} cost the same at 10M tokens/mo`;

  const summaryParts: string[] = [];
  if (tier10m.modelACheapestUsd != null && tier10m.modelBCheapestUsd != null) {
    summaryParts.push(
      isZh
        ? `按 10M tokens/月（8M 输入 + 2M 输出）最低付费渠道估算，${sideA.displayName} 约 ${formatUsdShort(tier10m.modelACheapestUsd, locale)}/月，${sideB.displayName} 约 ${formatUsdShort(tier10m.modelBCheapestUsd, locale)}/月，月差 ${formatUsdShort(tier10m.cheapestDiffUsd, locale)}。`
        : `At 10M tokens/mo (8M input + 2M output) on the lowest paid channel, ${sideA.displayName} costs ${formatUsdShort(tier10m.modelACheapestUsd, locale)}/mo vs ${formatUsdShort(tier10m.modelBCheapestUsd, locale)}/mo for ${sideB.displayName} (${formatUsdShort(tier10m.cheapestDiffUsd, locale)}/mo difference).`,
    );
  }
  if (arenaDiff.winner === 'a' || arenaDiff.winner === 'b') {
    const winner = arenaDiff.winner === 'a' ? sideA : sideB;
    const loser = arenaDiff.winner === 'a' ? sideB : sideA;
    summaryParts.push(
      isZh
        ? `在 Agent Arena 基准中，${winner.displayName}（${winner.arenaScore}%）领先 ${loser.displayName}（${loser.arenaScore}%）${arenaDiff.delta} 个百分点。`
        : `On Agent Arena, ${winner.displayName} (${winner.arenaScore}%) leads ${loser.displayName} (${loser.arenaScore}%) by ${arenaDiff.delta} points.`,
    );
  } else if (sideA.contextWindow && sideB.contextWindow && sideA.contextWindow !== sideB.contextWindow) {
    const larger = sideA.contextWindow > sideB.contextWindow ? sideA : sideB;
    const smaller = sideA.contextWindow > sideB.contextWindow ? sideB : sideA;
    summaryParts.push(
      isZh
        ? `上下文窗口方面，${larger.displayName}（${formatContextShort(larger.contextWindow, locale)}）大于 ${smaller.displayName}（${formatContextShort(smaller.contextWindow, locale)}）。`
        : `${larger.displayName} offers a larger context window (${formatContextShort(larger.contextWindow, locale)} vs ${formatContextShort(smaller.contextWindow, locale)}).`,
    );
  }

  const faqs = buildPairFaqs(sideA, sideB, cheapestInputDiff, arenaDiff, usageTiers, locale);

  return {
    canonicalPair,
    sideA,
    sideB,
    cheapestInputDiff,
    officialInputDiff,
    arenaDiff,
    contextDiff,
    usageTiers,
    sharedBenchmarks,
    verdict: {
      headline,
      summary: summaryParts.join(' '),
      priceWinnerLabel,
      performanceWinnerLabel,
      contextWinnerLabel,
      chinaAccessWinnerLabel,
    },
    faqs,
  };
}

function buildPairFaqs(
  sideA: ModelComparisonSide,
  sideB: ModelComparisonSide,
  cheapestInputDiff: { cheaper: 'a' | 'b' | 'tie' | null; savingsPct: number | null },
  arenaDiff: { winner: 'a' | 'b' | 'tie' | null; delta: number | null },
  usageTiers: UsageTierComparison[],
  locale: Locale,
): PairFaqItem[] {
  const isZh = locale === 'zh';
  const aName = sideA.displayName;
  const bName = sideB.displayName;
  const tier10m = usageTiers[1];

  const faq1Question = isZh
    ? `${aName} 和 ${bName} 哪个 API 更便宜？`
    : `Which API is cheaper: ${aName} or ${bName}?`;
  const aCheapestStr = `${formatUsdShort(sideA.cheapestInputUsd, locale)}/${formatUsdShort(sideA.cheapestOutputUsd, locale)}`;
  const bCheapestStr = `${formatUsdShort(sideB.cheapestInputUsd, locale)}/${formatUsdShort(sideB.cheapestOutputUsd, locale)}`;
  let faq1Answer: string;
  if (tier10m.cheapestWinner === 'a' || tier10m.cheapestWinner === 'b') {
    const winner = tier10m.cheapestWinner === 'a' ? sideA : sideB;
    faq1Answer = isZh
      ? `按当前收录最低付费渠道折算美元对比，${winner.displayName} 更便宜。${aName} 最低输入/输出价为 ${aCheapestStr}（每百万 tokens），${bName} 为 ${bCheapestStr}。在 10M tokens/月（8M 输入 + 2M 输出）典型用量下，两者月费分别为 ${formatUsdShort(tier10m.modelACheapestUsd, locale)} 与 ${formatUsdShort(tier10m.modelBCheapestUsd, locale)}，相差 ${formatUsdShort(tier10m.cheapestDiffUsd, locale)}（约 ${tier10m.cheapestDiffPct ?? 0}%）。`
      : `Based on the lowest USD-normalised paid channel prices, ${winner.displayName} is cheaper. ${aName} starts at ${aCheapestStr} per 1M input/output tokens, compared to ${bCheapestStr} for ${bName}. At 10M tokens/month (8M input + 2M output), estimated monthly spend is ${formatUsdShort(tier10m.modelACheapestUsd, locale)} vs ${formatUsdShort(tier10m.modelBCheapestUsd, locale)} — a ${formatUsdShort(tier10m.cheapestDiffUsd, locale)} (${tier10m.cheapestDiffPct ?? 0}%) difference.`;
  } else {
    faq1Answer = isZh
      ? `${aName} 当前最低输入/输出价为 ${aCheapestStr}（每百万 tokens），${bName} 为 ${bCheapestStr}，在 10M tokens/月典型用量下月费持平${cheapestInputDiff.savingsPct ? `（输入单价差 ${cheapestInputDiff.savingsPct}%）` : ''}。`
      : `${aName} starts at ${aCheapestStr} per 1M input/output tokens and ${bName} starts at ${bCheapestStr}, costing the same at 10M tokens/month.`;
  }

  const faq2Question = isZh
    ? `通过第三方或聚合渠道调用 ${aName} 与 ${bName}，比官方能省多少？`
    : `How much can you save using third-party channels vs official APIs for ${aName} and ${bName}?`;
  const formatChannelSavings = (side: ModelComparisonSide) => {
    if (side.officialVsCheapestSavingsPct != null && side.officialVsCheapestSavingsPct > 0 && side.cheapestChannel) {
      return isZh
        ? `${side.displayName} 共有 ${side.channelCount} 个标准渠道，最低付费渠道（${side.cheapestChannel.providers.name}）输入单价比官方低 ${side.officialVsCheapestSavingsPct}%`
        : `${side.displayName} is tracked across ${side.channelCount} standard channels, with ${side.cheapestChannel.providers.name} priced ${side.officialVsCheapestSavingsPct}% below official input rates`;
    }
    if (side.officialChannel) {
      return isZh
        ? `${side.displayName} 收录 ${side.channelCount} 个标准渠道，目前官方渠道（${side.officialChannel.providers.name}）本身就是最低付费基准`
        : `${side.displayName} is tracked across ${side.channelCount} standard channels, and the official channel (${side.officialChannel.providers.name}) currently matches or sets the lowest paid input rate`;
    }
    return isZh
      ? `${side.displayName} 当前收录 ${side.channelCount} 个标准渠道报价（暂未收录官方直连价作为基准）`
      : `${side.displayName} is tracked across ${side.channelCount} standard channels (no official baseline price is currently recorded)`;
  };
  const faq2Answer = isZh
    ? `${formatChannelSavings(sideA)}；${formatChannelSavings(sideB)}。实际采购前建议同时核对速率限制、缓存折扣与数据隐私条款。`
    : `${formatChannelSavings(sideA)}; ${formatChannelSavings(sideB)}. Always verify rate limits, prompt-caching terms, and data retention policies before switching channels.`;

  const faq3Question = isZh
    ? `${aName} 和 ${bName} 的性能基准与上下文窗口怎么对比？`
    : `How do ${aName} and ${bName} compare on benchmarks and context window?`;
  const aCtx = formatContextShort(sideA.contextWindow, locale);
  const bCtx = formatContextShort(sideB.contextWindow, locale);
  let arenaSentence: string;
  if (arenaDiff.winner === 'a' || arenaDiff.winner === 'b') {
    const win = arenaDiff.winner === 'a' ? sideA : sideB;
    const lose = arenaDiff.winner === 'a' ? sideB : sideA;
    arenaSentence = isZh
      ? `Agent Arena 分数方面，${win.displayName} 为 ${win.arenaScore}%，高于 ${lose.displayName} 的 ${lose.arenaScore}%（差值 ${arenaDiff.delta} 个百分点）。`
      : `On Agent Arena, ${win.displayName} scores ${win.arenaScore}% vs ${lose.displayName} at ${lose.arenaScore}% (a ${arenaDiff.delta}-point lead).`;
  } else if (arenaDiff.winner === 'tie') {
    arenaSentence = isZh
      ? `两者在 Agent Arena 均录得 ${sideA.arenaScore}% 的同分成绩。`
      : `Both models record an identical ${sideA.arenaScore}% Agent Arena score.`;
  } else {
    arenaSentence = isZh
      ? `目前仅部分或暂无同口径 Agent Arena 成绩（${aName}: ${sideA.arenaScore != null ? `${sideA.arenaScore}%` : '暂无'}，${bName}: ${sideB.arenaScore != null ? `${sideB.arenaScore}%` : '暂无'}）。`
      : `Comparable Agent Arena scores are not yet recorded for both models (${aName}: ${sideA.arenaScore != null ? `${sideA.arenaScore}%` : 'N/A'}, ${bName}: ${sideB.arenaScore != null ? `${sideB.arenaScore}%` : 'N/A'}).`;
  }
  const faq3Answer = isZh
    ? `${arenaSentence} 上下文窗口方面，${aName} 支持 ${aCtx} tokens，${bName} 支持 ${bCtx} tokens。`
    : `${arenaSentence} For context length, ${aName} supports ${aCtx} tokens while ${bName} supports ${bCtx} tokens.`;

  const faq4Question = isZh
    ? `中国大陆开发者能否直连调用 ${aName} 和 ${bName}？`
    : `Can developers in Mainland China access ${aName} and ${bName} directly?`;
  const faq4Answer = isZh
    ? `${aName}：${sideA.chinaAccess.label}，${sideA.chinaAccess.detail} ${bName}：${sideB.chinaAccess.label}，${sideB.chinaAccess.detail}`
    : `${aName}: ${sideA.chinaAccess.label} — ${sideA.chinaAccess.detail} ${bName}: ${sideB.chinaAccess.label} — ${sideB.chinaAccess.detail}`;

  return [
    { question: faq1Question, answer: faq1Answer },
    { question: faq2Question, answer: faq2Answer },
    { question: faq3Question, answer: faq3Answer },
    { question: faq4Question, answer: faq4Answer },
  ];
}
