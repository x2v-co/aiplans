import { AFFILIATE_PARTNER_CONFIGS } from './affiliate-links';
import { normalizeChannelType } from './channel-price-utils';

type NormalizedChannelType = ReturnType<typeof normalizeChannelType>;
import {
  channelInputPer1M,
  channelInputUsdPer1M,
  channelOutputPer1M,
  channelOutputUsdPer1M,
  hasUsableTokenPrice,
  isTokenPriceUnit,
  isZeroPricedChannel,
  normalizedPricePer1M,
  standardChannels,
} from './compare-model-pairs';
import { formatPrice, type CurrencyCode } from './currency';
import { isDuplicateModelSlug, JUNK_MODEL_SLUGS } from './duplicate-model-slugs';
import type { ChannelPrice, GroupedProduct } from './grouped-products';
import { isPrimaryModelVariant, modelFreshnessTime } from './model-freshness';
import { formatModelName } from './model-names';
import { providerDisplayName } from './provider-display-name';
import type { Locale } from './seo';
import { deriveProviderRegions, formatAvailableIn, sourcedChinaAccess } from './supported-regions';

export const PROVIDER_PAIR_SEPARATOR = '-vs-';
export const DEFAULT_PROVIDER_WHITELIST_MAX_PAIRS = 22;

const AFFILIATE_SLUG_SET: ReadonlySet<string> = new Set(
  AFFILIATE_PARTNER_CONFIGS.flatMap((cfg) => cfg.slugs),
);

const NON_TEXT_SLUG_RE =
  /(?:^|-)(?:audio|image|realtime|transcribe|tts|embedding|rerank|ocr|search|latest|er|rosalind)(?:-|$)/;

export interface ParsedProviderPair {
  left: string;
  right: string;
  ordered: [string, string];
  canonicalPair: string;
  isCanonicalOrder: boolean;
}

export interface ProviderModelQuote {
  modelSlug: string;
  modelName: string;
  vendorName: string;
  arenaScore: number | null;
  contextWindow: number | null;
  totalChannelCount: number;
  freshnessMs: number;
  channel: ChannelPrice;
  inputNativePer1M: number;
  outputNativePer1M: number;
  currency: CurrencyCode;
  inputUsdPer1M: number;
  outputUsdPer1M: number;
  /** Standard 80% input + 20% output blended USD cost per 1M tokens. */
  blendedUsdPer1M: number;
  isFree: boolean;
}

export interface ProviderCatalogEntry {
  slug: string;
  provider: ChannelPrice['providers'];
  channelType: NormalizedChannelType;
  quotes: Map<string, ProviderModelQuote>;
  paidQuotes: ProviderModelQuote[];
  freeQuotes: ProviderModelQuote[];
  standardModelCount: number;
  paidModelCount: number;
  freeModelCount: number;
  cheapestPaidQuote: ProviderModelQuote | null;
  cheapestInputUsd: number | null;
  cheapestOutputUsd: number | null;
  medianInputUsd: number | null;
  medianOutputUsd: number | null;
  primaryCurrency: CurrencyCode;
  supportsCnyBilling: boolean;
  isAffiliatePartner: boolean;
}

export interface ProviderComparisonPair {
  pairSlug: string;
  slugA: string;
  slugB: string;
  providerA: ProviderCatalogEntry;
  providerB: ProviderCatalogEntry;
  overlapCount: number;
  intentScore: number;
}

export interface ProviderChinaPaymentSummary {
  hasDirectAccess: boolean | null;
  isChinaRegion: boolean;
  supportsCnyBilling: boolean;
  alipayWechatStatus: 'supported' | 'verify' | 'international_only';
  availableInLabel: string | null;
  accessLabel: string;
  paymentLabel: string;
  detail: string;
}

export interface ProviderComparisonSide {
  entry: ProviderCatalogEntry;
  displayName: string;
  channelTypeLabel: string;
  chinaPayment: ProviderChinaPaymentSummary;
  topExclusiveModels: ProviderModelQuote[];
}

export interface OverlappingModelComparison {
  modelSlug: string;
  modelName: string;
  arenaScore: number | null;
  contextWindow: number | null;
  quoteA: ProviderModelQuote;
  quoteB: ProviderModelQuote;
  /** Comparison of paid-vs-paid USD/1M input rates. */
  inputDiff: { cheaper: 'a' | 'b' | 'tie' | null; savingsPct: number | null };
  /** Comparison of paid-vs-paid USD/1M output rates. */
  outputDiff: { cheaper: 'a' | 'b' | 'tie' | null; savingsPct: number | null };
  /** Comparison of paid-vs-paid 80/20 blended USD/1M rates. */
  blendedDiff: { cheaper: 'a' | 'b' | 'tie' | null; savingsPct: number | null };
}

export interface ProviderPairFaqItem {
  question: string;
  answer: string;
}

export interface ProviderPairComparison {
  canonicalPair: string;
  sideA: ProviderComparisonSide;
  sideB: ProviderComparisonSide;
  overlappingModels: OverlappingModelComparison[];
  overlapSummary: {
    totalOverlap: number;
    paidOverlap: number;
    aCheaperCount: number;
    bCheaperCount: number;
    tieCount: number;
    avgSavingsPctWhenACheaper: number | null;
    avgSavingsPctWhenBCheaper: number | null;
  };
  medianInputDiff: { cheaper: 'a' | 'b' | 'tie' | null; savingsPct: number | null };
  medianOutputDiff: { cheaper: 'a' | 'b' | 'tie' | null; savingsPct: number | null };
  verdict: {
    headline: string;
    summary: string;
    pricingWinnerLabel: string;
    coverageWinnerLabel: string;
    medianRateLabel: string;
    chinaPaymentLabel: string;
  };
  faqs: ProviderPairFaqItem[];
}

function compareSlugOrder(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function isValidProviderSlugPart(slug: string): boolean {
  if (!slug || slug.length > 90) return false;
  if (/\s|\//.test(slug)) return false;
  return true;
}

/** Deterministic alphabetical provider pair slug: `<slugA>-vs-<slugB>` where slugA < slugB. */
export function canonicalProviderPairSlug(slugA: string, slugB: string): string {
  const a = slugA.trim();
  const b = slugB.trim();
  const [first, second] = compareSlugOrder(a, b) <= 0 ? [a, b] : [b, a];
  return `${first}${PROVIDER_PAIR_SEPARATOR}${second}`;
}

/**
 * Parse `<left>-vs-<right>` into two provider slugs and report whether the raw input
 * is already in exact canonical alphabetical order (including no extra whitespace).
 * Supports multi-hyphen provider slugs and disambiguates using `knownSlugs` when provided.
 */
export function parseProviderPairSlug(
  rawPair: string,
  knownSlugs?: ReadonlySet<string>,
): ParsedProviderPair | null {
  const pair = rawPair.trim();
  if (!pair || !pair.includes(PROVIDER_PAIR_SEPARATOR)) return null;

  const indices: number[] = [];
  let searchFrom = 0;
  while (searchFrom < pair.length) {
    const idx = pair.indexOf(PROVIDER_PAIR_SEPARATOR, searchFrom);
    if (idx === -1) break;
    indices.push(idx);
    searchFrom = idx + PROVIDER_PAIR_SEPARATOR.length;
  }

  let left: string | null = null;
  let right: string | null = null;

  if (knownSlugs && knownSlugs.size > 0) {
    for (const idx of indices) {
      const candidateLeft = pair.slice(0, idx);
      const candidateRight = pair.slice(idx + PROVIDER_PAIR_SEPARATOR.length);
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
    right = pair.slice(indices[0] + PROVIDER_PAIR_SEPARATOR.length);
  }

  if (!isValidProviderSlugPart(left) || !isValidProviderSlugPart(right) || left === right) {
    return null;
  }

  const ordered: [string, string] = compareSlugOrder(left, right) < 0 ? [left, right] : [right, left];
  const canonicalPair = `${ordered[0]}${PROVIDER_PAIR_SEPARATOR}${ordered[1]}`;
  return {
    left,
    right,
    ordered,
    canonicalPair,
    isCanonicalOrder: rawPair === canonicalPair,
  };
}

function isStandardPrimaryTextProduct(product: GroupedProduct): boolean {
  const slug = product.slug.toLowerCase();
  if (!isPrimaryModelVariant(slug) || slug.startsWith('~')) return false;
  if (isDuplicateModelSlug(product.slug) || JUNK_MODEL_SLUGS.has(product.slug)) return false;
  if (product.modelCategory && product.modelCategory !== 'text') return false;
  if (NON_TEXT_SLUG_RE.test(slug)) return false;
  return true;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function computeSavingsPct(cheaperUsd: number | null, higherUsd: number | null): number | null {
  if (cheaperUsd == null || higherUsd == null || higherUsd <= 0) return null;
  if (cheaperUsd >= higherUsd) return 0;
  return Math.round(((higherUsd - cheaperUsd) / higherUsd) * 1000) / 10;
}

function compareUsdPair(aUsd: number | null, bUsd: number | null): {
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

function modelSortRank(quote: ProviderModelQuote): number {
  const arena = quote.arenaScore != null ? quote.arenaScore * 4 : 0;
  const channels = Math.min(quote.totalChannelCount, 15) * 4;
  const freshness = quote.freshnessMs > Date.UTC(2024, 0, 1)
    ? Math.min(20, (quote.freshnessMs - Date.UTC(2024, 0, 1)) / (86_400_000 * 60))
    : 0;
  return arena + channels + freshness;
}

/**
 * Aggregate all eligible API providers from grouped LLM products, strictly
 * reusing P0 standard-channel and token-unit filters (`!cp.variant?.length`,
 * `isTokenPriceUnit`, `normalizedPricePer1M`, `!isDuplicateModelSlug`,
 * `!JUNK_MODEL_SLUGS`). Only providers with >= 1 paid token-priced model are returned.
 */
export function buildProviderCatalog(
  products: readonly GroupedProduct[],
): Map<string, ProviderCatalogEntry> {
  const byProvider = new Map<
    string,
    {
      provider: ChannelPrice['providers'];
      quotes: Map<string, ProviderModelQuote>;
    }
  >();

  for (const product of products) {
    if (!isStandardPrimaryTextProduct(product)) continue;
    const stdChannels = standardChannels(product);
    const usableCount = stdChannels.filter(
      (cp) => isTokenPriceUnit(cp.price_unit) && hasUsableTokenPrice(cp),
    ).length;

    for (const cp of stdChannels) {
      if (!cp.providers?.slug) continue;
      if (!isTokenPriceUnit(cp.price_unit)) continue;
      const inputNative = normalizedPricePer1M(cp.input_price_per_1m, cp.price_unit);
      const outputNative = normalizedPricePer1M(cp.output_price_per_1m, cp.price_unit);
      if (inputNative == null || outputNative == null) continue;

      const inputUsd = channelInputUsdPer1M(cp);
      const outputUsd = channelOutputUsdPer1M(cp);
      if (inputUsd == null || outputUsd == null) continue;

      const providerSlug = cp.providers.slug.trim();
      if (!providerSlug) continue;

      let bucket = byProvider.get(providerSlug);
      if (!bucket) {
        bucket = {
          provider: cp.providers,
          quotes: new Map<string, ProviderModelQuote>(),
        };
        byProvider.set(providerSlug, bucket);
      }

      const isFree = isZeroPricedChannel(cp);
      const quote: ProviderModelQuote = {
        modelSlug: product.slug,
        modelName: formatModelName(product.name),
        vendorName: product.providers?.name || cp.providers.name,
        arenaScore: product.benchmark_arena_elo ?? null,
        contextWindow: product.context_window > 0 ? product.context_window : null,
        totalChannelCount: usableCount,
        freshnessMs: modelFreshnessTime(product),
        channel: cp,
        inputNativePer1M: channelInputPer1M(cp) ?? inputNative,
        outputNativePer1M: channelOutputPer1M(cp) ?? outputNative,
        currency: ((cp.currency || 'USD').toUpperCase() as CurrencyCode),
        inputUsdPer1M: inputUsd,
        outputUsdPer1M: outputUsd,
        blendedUsdPer1M: inputUsd * 0.8 + outputUsd * 0.2,
        isFree,
      };

      const existing = bucket.quotes.get(product.slug);
      if (!existing) {
        bucket.quotes.set(product.slug, quote);
      } else {
        // Prefer paid over free for canonical channel pricing; among same tier prefer lower blended USD.
        if (existing.isFree && !quote.isFree) {
          bucket.quotes.set(product.slug, quote);
        } else if (existing.isFree === quote.isFree && quote.blendedUsdPer1M < existing.blendedUsdPer1M) {
          bucket.quotes.set(product.slug, quote);
        }
      }
    }
  }

  const catalog = new Map<string, ProviderCatalogEntry>();
  for (const [slug, bucket] of byProvider.entries()) {
    const allQuotes = [...bucket.quotes.values()];
    const paidQuotes = allQuotes
      .filter((q) => !q.isFree)
      .sort((a, b) => modelSortRank(b) - modelSortRank(a) || compareSlugOrder(a.modelSlug, b.modelSlug));
    const freeQuotes = allQuotes.filter((q) => q.isFree);

    // Require at least one standard PAID token-priced model to qualify.
    if (paidQuotes.length === 0) continue;

    const twoWayPaidQuotes = paidQuotes.filter(
      (q) => q.inputUsdPer1M > 0 && q.outputUsdPer1M > 0,
    );
    const cheapestPool = twoWayPaidQuotes.length > 0 ? twoWayPaidQuotes : paidQuotes;
    const cheapestPaidQuote = [...cheapestPool].sort(
      (a, b) =>
        a.blendedUsdPer1M - b.blendedUsdPer1M
        || a.inputUsdPer1M - b.inputUsdPer1M
        || compareSlugOrder(a.modelSlug, b.modelSlug),
    )[0] ?? null;

    const inputValues = paidQuotes.map((q) => q.inputUsdPer1M);
    const outputValues = paidQuotes.map((q) => q.outputUsdPer1M);

    const currencyCounts = new Map<CurrencyCode, number>();
    for (const q of paidQuotes) {
      currencyCounts.set(q.currency, (currencyCounts.get(q.currency) ?? 0) + 1);
    }
    const primaryCurrency =
      [...currencyCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
      ?? (bucket.provider.region === 'china' ? 'CNY' : 'USD');

    const supportsCnyBilling =
      bucket.provider.region === 'china' || paidQuotes.some((q) => q.currency === 'CNY');

    catalog.set(slug, {
      slug,
      provider: bucket.provider,
      channelType: normalizeChannelType(bucket.provider.type),
      quotes: bucket.quotes,
      paidQuotes,
      freeQuotes,
      standardModelCount: allQuotes.length,
      paidModelCount: paidQuotes.length,
      freeModelCount: freeQuotes.length,
      cheapestPaidQuote,
      cheapestInputUsd: cheapestPaidQuote?.inputUsdPer1M ?? null,
      cheapestOutputUsd: cheapestPaidQuote?.outputUsdPer1M ?? null,
      medianInputUsd: median(inputValues),
      medianOutputUsd: median(outputValues),
      primaryCurrency,
      supportsCnyBilling,
      isAffiliatePartner: AFFILIATE_SLUG_SET.has(slug.toLowerCase()),
    });
  }

  return catalog;
}

type ProviderSlotId =
  | 'openrouter'
  | 'siliconflow'
  | 'volcengine'
  | 'aliyun'
  | 'aws-bedrock'
  | 'google-vertex'
  | 'azure-openai'
  | 'deepseek'
  | 'openai'
  | 'anthropic'
  | 'google'
  | 'together'
  | 'fireworks'
  | 'groq'
  | 'zhipu'
  | 'moonshot'
  | 'minimax'
  | 'xai'
  | 'mistral';

interface ProviderSlotRule {
  id: ProviderSlotId;
  exactSlugs: readonly string[];
  match?: (entry: ProviderCatalogEntry) => boolean;
}

const PROVIDER_SLOT_RULES: readonly ProviderSlotRule[] = [
  { id: 'openrouter', exactSlugs: ['openrouter'] },
  {
    id: 'siliconflow',
    exactSlugs: ['siliconflow', 'siliconflow-cn', 'siliconflow-global'],
    match: (e) => e.slug.toLowerCase().includes('siliconflow'),
  },
  {
    id: 'volcengine',
    exactSlugs: ['volcengine', 'seed', 'volcengine-ark', 'doubao', 'ark'],
    match: (e) => /volcengine|volces|doubao/.test(e.slug.toLowerCase()),
  },
  {
    id: 'aliyun',
    exactSlugs: ['aliyun', 'aliyun-bailian', 'dashscope', 'qwen', 'alibaba', 'alibaba-cloud'],
    match: (e) => /aliyun|dashscope|bailian/.test(e.slug.toLowerCase()),
  },
  {
    id: 'aws-bedrock',
    exactSlugs: ['aws-bedrock', 'bedrock', 'amazon-bedrock'],
    match: (e) => e.slug.toLowerCase().includes('bedrock'),
  },
  {
    id: 'google-vertex',
    exactSlugs: ['vertex-ai', 'google-vertex', 'vertex', 'gcp-vertex'],
    match: (e) => e.slug.toLowerCase().includes('vertex'),
  },
  {
    id: 'azure-openai',
    exactSlugs: ['azure-openai', 'azure', 'azure-ai'],
    match: (e) => e.slug.toLowerCase().includes('azure'),
  },
  { id: 'deepseek', exactSlugs: ['deepseek'] },
  { id: 'openai', exactSlugs: ['openai'] },
  { id: 'anthropic', exactSlugs: ['anthropic'] },
  {
    id: 'google',
    exactSlugs: ['google-gemini', 'google', 'google-ai', 'gemini'],
    match: (e) => e.slug.toLowerCase().includes('gemini'),
  },
  {
    id: 'together',
    exactSlugs: ['together-ai', 'together'],
    match: (e) => e.slug.toLowerCase().startsWith('together'),
  },
  {
    id: 'fireworks',
    exactSlugs: ['fireworks', 'fireworks-ai'],
    match: (e) => e.slug.toLowerCase().startsWith('fireworks'),
  },
  { id: 'groq', exactSlugs: ['groq'] },
  {
    id: 'zhipu',
    exactSlugs: ['zhipu-china', 'zhipu', 'zhipu-global', 'bigmodel', 'z-ai'],
    match: (e) => /zhipu|bigmodel/.test(e.slug.toLowerCase()),
  },
  {
    id: 'moonshot',
    exactSlugs: ['moonshot-china', 'moonshot', 'moonshot-global', 'kimi'],
    match: (e) => /moonshot|kimi/.test(e.slug.toLowerCase()),
  },
  {
    id: 'minimax',
    exactSlugs: ['minimax-china', 'minimax', 'minimax-global'],
    match: (e) => e.slug.toLowerCase().startsWith('minimax'),
  },
  { id: 'xai', exactSlugs: ['xai', 'grok'] },
  { id: 'mistral', exactSlugs: ['mistral', 'mistral-ai'] },
];

/** Ordered high-search-intent & affiliate-convertible API provider duels. */
const CURATED_PROVIDER_BLUEPRINTS: readonly (readonly [ProviderSlotId, ProviderSlotId, number])[] = [
  ['openrouter', 'siliconflow', 100],
  ['siliconflow', 'volcengine', 99],
  ['siliconflow', 'aliyun', 98],
  ['volcengine', 'aliyun', 97],
  ['siliconflow', 'deepseek', 96],
  ['openrouter', 'together', 95],
  ['openrouter', 'fireworks', 94],
  ['openrouter', 'deepseek', 93],
  ['openrouter', 'openai', 92],
  ['openrouter', 'anthropic', 91],
  ['volcengine', 'deepseek', 90],
  ['aliyun', 'deepseek', 89],
  ['openrouter', 'volcengine', 88],
  ['openrouter', 'aliyun', 87],
  ['aws-bedrock', 'google-vertex', 86],
  ['aws-bedrock', 'azure-openai', 85],
  ['google-vertex', 'azure-openai', 84],
  ['together', 'fireworks', 83],
  ['openai', 'anthropic', 82],
  ['openai', 'google', 81],
  ['anthropic', 'google', 80],
  ['deepseek', 'openai', 79],
  ['zhipu', 'moonshot', 78],
  ['zhipu', 'deepseek', 77],
  ['siliconflow', 'zhipu', 76],
  ['aws-bedrock', 'anthropic', 75],
  ['azure-openai', 'openai', 74],
  ['google-vertex', 'google', 73],
  ['together', 'groq', 72],
  ['fireworks', 'groq', 71],
  ['aliyun', 'zhipu', 70],
  ['volcengine', 'moonshot', 69],
];

function resolveProviderSlot(
  rule: ProviderSlotRule,
  catalog: ReadonlyMap<string, ProviderCatalogEntry>,
): ProviderCatalogEntry | undefined {
  const entries = [...catalog.values()];
  const exactRank = new Map(rule.exactSlugs.map((slug, idx) => [slug, idx]));
  const exactMatches = entries.filter((entry) => exactRank.has(entry.slug.toLowerCase()));
  if (exactMatches.length > 0) {
    exactMatches.sort(
      (a, b) =>
        b.paidModelCount - a.paidModelCount
        || (exactRank.get(a.slug.toLowerCase()) ?? 999) - (exactRank.get(b.slug.toLowerCase()) ?? 999)
        || compareSlugOrder(a.slug, b.slug),
    );
    return exactMatches[0];
  }
  if (rule.match) {
    const matches = entries
      .filter(rule.match)
      .sort((a, b) => b.paidModelCount - a.paidModelCount || compareSlugOrder(a.slug, b.slug));
    if (matches.length > 0) return matches[0];
  }
  return undefined;
}

function countOverlappingModels(a: ProviderCatalogEntry, b: ProviderCatalogEntry): number {
  let count = 0;
  for (const slug of a.quotes.keys()) {
    if (b.quotes.has(slug)) count++;
  }
  return count;
}

/**
 * Generate a deterministic whitelist of 15–25 high-intent API provider/aggregator
 * comparison pairs from real grouped LLM products. Never invents providers or prices.
 */
export function generateWhitelistProviderPairs(
  products: readonly GroupedProduct[],
  options?: { maxPairs?: number; catalog?: ReadonlyMap<string, ProviderCatalogEntry> },
): ProviderComparisonPair[] {
  const maxPairs = Math.max(1, options?.maxPairs ?? DEFAULT_PROVIDER_WHITELIST_MAX_PAIRS);
  const catalog = options?.catalog ?? buildProviderCatalog(products);
  if (catalog.size < 2) return [];

  const resolvedSlots = new Map<ProviderSlotId, ProviderCatalogEntry>();
  for (const rule of PROVIDER_SLOT_RULES) {
    const match = resolveProviderSlot(rule, catalog);
    if (match) resolvedSlots.set(rule.id, match);
  }

  const pairs: ProviderComparisonPair[] = [];
  const seen = new Set<string>();

  const addPair = (
    p1: ProviderCatalogEntry,
    p2: ProviderCatalogEntry,
    baseScore: number,
  ) => {
    if (p1.slug === p2.slug) return;
    const [providerA, providerB] = compareSlugOrder(p1.slug, p2.slug) < 0 ? [p1, p2] : [p2, p1];
    const pairSlug = `${providerA.slug}${PROVIDER_PAIR_SEPARATOR}${providerB.slug}`;
    if (seen.has(pairSlug)) return;
    seen.add(pairSlug);

    const overlapCount = countOverlappingModels(providerA, providerB);
    const affiliateBonus =
      (providerA.isAffiliatePartner ? 3 : 0) + (providerB.isAffiliatePartner ? 3 : 0);
    const overlapBonus = Math.min(8, overlapCount);

    pairs.push({
      pairSlug,
      slugA: providerA.slug,
      slugB: providerB.slug,
      providerA,
      providerB,
      overlapCount,
      intentScore: baseScore + affiliateBonus + overlapBonus,
    });
  };

  for (const [slotA, slotB, score] of CURATED_PROVIDER_BLUEPRINTS) {
    const entryA = resolvedSlots.get(slotA);
    const entryB = resolvedSlots.get(slotB);
    if (entryA && entryB) {
      addPair(entryA, entryB, score);
    }
  }

  // Deterministic backfill from remaining eligible providers (preferring overlapping multi-model channels)
  if (pairs.length < maxPairs) {
    const ranked = [...catalog.values()]
      .sort(
        (a, b) =>
          Number(b.isAffiliatePartner) - Number(a.isAffiliatePartner)
          || b.paidModelCount - a.paidModelCount
          || compareSlugOrder(a.slug, b.slug),
      )
      .slice(0, 14);

    const candidates: Array<{ p1: ProviderCatalogEntry; p2: ProviderCatalogEntry; score: number }> = [];
    for (let i = 0; i < ranked.length; i++) {
      for (let j = i + 1; j < ranked.length; j++) {
        const p1 = ranked[i];
        const p2 = ranked[j];
        const overlap = countOverlappingModels(p1, p2);
        const bothMultiModel = p1.paidModelCount >= 2 && p2.paidModelCount >= 2;
        const score = 40 + Math.min(20, overlap * 3) + (bothMultiModel ? 8 : 0);
        candidates.push({ p1, p2, score });
      }
    }
    candidates.sort(
      (a, b) =>
        b.score - a.score
        || compareSlugOrder(canonicalProviderPairSlug(a.p1.slug, a.p2.slug), canonicalProviderPairSlug(b.p1.slug, b.p2.slug)),
    );
    for (const candidate of candidates) {
      if (pairs.length >= maxPairs) break;
      addPair(candidate.p1, candidate.p2, candidate.score);
    }
  }

  return pairs
    .sort((a, b) => b.intentScore - a.intentScore || compareSlugOrder(a.pairSlug, b.pairSlug))
    .slice(0, maxPairs);
}

/**
 * Return related whitelisted provider comparison pairs for one or more provider slugs.
 * Strictly links only to authoritative whitelisted pairs.
 */
export function getRelatedProviderPairs(
  providerSlugs: string | readonly string[],
  products: readonly GroupedProduct[],
  options?: {
    excludePairSlug?: string;
    limit?: number;
    whitelistPairs?: readonly ProviderComparisonPair[];
  },
): ProviderComparisonPair[] {
  const limit = Math.max(1, options?.limit ?? 6);
  const targets = new Set(Array.isArray(providerSlugs) ? providerSlugs : [providerSlugs]);
  const whitelist = options?.whitelistPairs ?? generateWhitelistProviderPairs(products);

  const direct = whitelist.filter(
    (pair) =>
      pair.pairSlug !== options?.excludePairSlug
      && (targets.has(pair.slugA) || targets.has(pair.slugB)),
  );
  if (direct.length >= limit) return direct.slice(0, limit);

  const rest = whitelist.filter(
    (pair) =>
      pair.pairSlug !== options?.excludePairSlug
      && !direct.some((d) => d.pairSlug === pair.pairSlug),
  );
  return [...direct, ...rest].slice(0, limit);
}

function channelTypeDisplay(type: NormalizedChannelType, locale: Locale): string {
  if (locale === 'zh') {
    return { official: '官方直连', cloud: '云厂商平台', aggregator: '多模型聚合商', reseller: '第三方代理' }[type];
  }
  return { official: 'Official API', cloud: 'Cloud Platform', aggregator: 'API Aggregator', reseller: 'API Reseller' }[type];
}

function buildChinaPaymentSummary(
  entry: ProviderCatalogEntry,
  locale: Locale,
): ProviderChinaPaymentSummary {
  const isZh = locale === 'zh';
  const evidence = deriveProviderRegions(entry.provider);
  const sourced = sourcedChinaAccess(evidence);
  const isChinaRegion = entry.provider.region === 'china';
  const supportsCnyBilling = entry.supportsCnyBilling;
  const availableInLabel = formatAvailableIn(evidence, { locale });

  if (sourced === true || (sourced === null && isChinaRegion)) {
    const alipayWechatStatus: ProviderChinaPaymentSummary['alipayWechatStatus'] =
      isChinaRegion || supportsCnyBilling ? 'supported' : 'verify';
    return {
      hasDirectAccess: true,
      isChinaRegion,
      supportsCnyBilling,
      alipayWechatStatus,
      availableInLabel,
      accessLabel: isZh ? '支持中国大陆直连' : 'Mainland China direct access',
      paymentLabel:
        alipayWechatStatus === 'supported'
          ? (isZh ? '人民币（CNY）计费 · 通常支持支付宝/微信' : 'CNY billing · Alipay / WeChat Pay typical')
          : (isZh ? `${entry.primaryCurrency} 计费 · 支付方式以官网为准` : `${entry.primaryCurrency} billing · verify local payment`),
      detail: isZh
        ? alipayWechatStatus === 'supported'
          ? '中国区服务且支持人民币计费，无需海外代理即可调用 API，控制台通常支持支付宝、微信支付及国内对公发票（具体以官方充值页为准）。'
          : '有官方来源确认支持中国大陆地区访问，按美元计费为主，是否支持支付宝/银联请以官方结算页为准。'
        : alipayWechatStatus === 'supported'
          ? 'China-region endpoint with CNY billing; directly reachable from Mainland China and typically supports Alipay, WeChat Pay, and domestic invoicing (verify on checkout).'
          : 'Verified region coverage includes Mainland China; billed primarily in USD — confirm card or local checkout methods on the provider console.',
    };
  }

  if (sourced === false) {
    return {
      hasDirectAccess: false,
      isChinaRegion,
      supportsCnyBilling,
      alipayWechatStatus: 'international_only',
      availableInLabel,
      accessLabel: isZh ? '官方不支持中国大陆直连' : 'Not officially supported in Mainland China',
      paymentLabel: isZh ? '美元计费 · 海外信用卡为主' : 'USD billing · International card required',
      detail: isZh
        ? `依据官方支持地区核验结果，该渠道不在中国大陆直接提供服务，需海外合规网络环境与国际信用卡/海外云账单结算，不支持人民币与微信/支付宝直充。${availableInLabel ? `官方支持范围：${availableInLabel}。` : ''}`
        : `Official supported-region documentation excludes Mainland China; requires international billing cards or cloud accounts rather than CNY Alipay/WeChat Pay.${availableInLabel ? ` Supported scope: ${availableInLabel}.` : ''}`,
    };
  }

  return {
    hasDirectAccess: null,
    isChinaRegion,
    supportsCnyBilling,
    alipayWechatStatus: supportsCnyBilling ? 'supported' : 'verify',
    availableInLabel,
    accessLabel: isZh ? '国际渠道（国内直连待核验）' : 'Global channel (CN access unverified)',
    paymentLabel: supportsCnyBilling
      ? (isZh ? '含人民币计费渠道 · 支付方式以官网为准' : 'CNY billing available · verify checkout')
      : (isZh ? `${entry.primaryCurrency} 计费 · 国际信用卡为主` : `${entry.primaryCurrency} billing · International cards`),
    detail: isZh
      ? `该渠道以 ${entry.primaryCurrency} 计费为主，暂未收录官方中国大陆支持地区说明；充值通常使用国际信用卡（部分聚合平台支持 Stripe 渠道），是否支持支付宝/微信以官方充值页为准。`
      : `Billed primarily in ${entry.primaryCurrency} without an audited Mainland China region notice; international credit cards are standard (verify any local payment options at checkout).`,
  };
}

function fmtUsdShort(value: number | null, locale: Locale): string {
  if (value == null) return '—';
  if (value > 0 && value < 0.01) return `$${value.toFixed(4)}`;
  return formatPrice(value, 'USD' as CurrencyCode, locale);
}

/**
 * Build the complete factual comparison payload between two API providers:
 * overlapping model rate table, coverage & median rates, China direct access
 * and Alipay/WeChat Pay comparison, TL;DR verdict, and 4 data-driven FAQs.
 */
export function buildProviderPairComparison(
  providerA: ProviderCatalogEntry,
  providerB: ProviderCatalogEntry,
  locale: Locale,
): ProviderPairComparison {
  const isZh = locale === 'zh';
  const canonicalPair = canonicalProviderPairSlug(providerA.slug, providerB.slug);

  const nameA = providerDisplayName(providerA.provider, locale) || providerA.provider.name || providerA.slug;
  const nameB = providerDisplayName(providerB.provider, locale) || providerB.provider.name || providerB.slug;

  const overlappingModels: OverlappingModelComparison[] = [];
  for (const [modelSlug, quoteA] of providerA.quotes.entries()) {
    const quoteB = providerB.quotes.get(modelSlug);
    if (!quoteB) continue;

    // Never produce misleading "-100%" savings when one side is a rate-limited free tier.
    const bothPaid = !quoteA.isFree && !quoteB.isFree;
    const inputDiff = bothPaid
      ? compareUsdPair(quoteA.inputUsdPer1M, quoteB.inputUsdPer1M)
      : { cheaper: null, savingsPct: null };
    const outputDiff = bothPaid
      ? compareUsdPair(quoteA.outputUsdPer1M, quoteB.outputUsdPer1M)
      : { cheaper: null, savingsPct: null };
    const blendedDiff = bothPaid
      ? compareUsdPair(quoteA.blendedUsdPer1M, quoteB.blendedUsdPer1M)
      : { cheaper: null, savingsPct: null };

    overlappingModels.push({
      modelSlug,
      modelName: quoteA.modelName,
      arenaScore: quoteA.arenaScore ?? quoteB.arenaScore,
      contextWindow: quoteA.contextWindow ?? quoteB.contextWindow,
      quoteA,
      quoteB,
      inputDiff,
      outputDiff,
      blendedDiff,
    });
  }

  overlappingModels.sort(
    (left, right) =>
      Math.max(modelSortRank(right.quoteA), modelSortRank(right.quoteB))
      - Math.max(modelSortRank(left.quoteA), modelSortRank(left.quoteB))
      || compareSlugOrder(left.modelSlug, right.modelSlug),
  );

  let paidOverlap = 0;
  let aCheaperCount = 0;
  let bCheaperCount = 0;
  let tieCount = 0;
  const aSavingsList: number[] = [];
  const bSavingsList: number[] = [];

  for (const row of overlappingModels) {
    if (row.quoteA.isFree || row.quoteB.isFree) continue;
    paidOverlap++;
    if (row.blendedDiff.cheaper === 'a') {
      aCheaperCount++;
      if (row.blendedDiff.savingsPct != null && row.blendedDiff.savingsPct > 0) {
        aSavingsList.push(row.blendedDiff.savingsPct);
      }
    } else if (row.blendedDiff.cheaper === 'b') {
      bCheaperCount++;
      if (row.blendedDiff.savingsPct != null && row.blendedDiff.savingsPct > 0) {
        bSavingsList.push(row.blendedDiff.savingsPct);
      }
    } else if (row.blendedDiff.cheaper === 'tie') {
      tieCount++;
    }
  }

  const avgSavingsPctWhenACheaper =
    aSavingsList.length > 0
      ? Math.round((aSavingsList.reduce((s, v) => s + v, 0) / aSavingsList.length) * 10) / 10
      : null;
  const avgSavingsPctWhenBCheaper =
    bSavingsList.length > 0
      ? Math.round((bSavingsList.reduce((s, v) => s + v, 0) / bSavingsList.length) * 10) / 10
      : null;

  const overlapSlugs = new Set(overlappingModels.map((item) => item.modelSlug));
  const topExclusiveA = providerA.paidQuotes
    .filter((q) => !overlapSlugs.has(q.modelSlug))
    .slice(0, 6);
  const topExclusiveB = providerB.paidQuotes
    .filter((q) => !overlapSlugs.has(q.modelSlug))
    .slice(0, 6);

  const sideA: ProviderComparisonSide = {
    entry: providerA,
    displayName: nameA,
    channelTypeLabel: channelTypeDisplay(providerA.channelType, locale),
    chinaPayment: buildChinaPaymentSummary(providerA, locale),
    topExclusiveModels: topExclusiveA,
  };

  const sideB: ProviderComparisonSide = {
    entry: providerB,
    displayName: nameB,
    channelTypeLabel: channelTypeDisplay(providerB.channelType, locale),
    chinaPayment: buildChinaPaymentSummary(providerB, locale),
    topExclusiveModels: topExclusiveB,
  };

  const medianInputDiff = compareUsdPair(providerA.medianInputUsd, providerB.medianInputUsd);
  const medianOutputDiff = compareUsdPair(providerA.medianOutputUsd, providerB.medianOutputUsd);

  // Verdict KPI labels
  let pricingWinnerLabel: string;
  if (paidOverlap > 0 && aCheaperCount !== bCheaperCount) {
    if (aCheaperCount > bCheaperCount) {
      pricingWinnerLabel = isZh
        ? `${nameA} 在 ${aCheaperCount}/${paidOverlap} 款重叠付费模型更省${avgSavingsPctWhenACheaper ? `（均省 ${avgSavingsPctWhenACheaper}%）` : ''}`
        : `${nameA} cheaper on ${aCheaperCount}/${paidOverlap} shared paid models${avgSavingsPctWhenACheaper ? ` (avg -${avgSavingsPctWhenACheaper}%)` : ''}`;
    } else {
      pricingWinnerLabel = isZh
        ? `${nameB} 在 ${bCheaperCount}/${paidOverlap} 款重叠付费模型更省${avgSavingsPctWhenBCheaper ? `（均省 ${avgSavingsPctWhenBCheaper}%）` : ''}`
        : `${nameB} cheaper on ${bCheaperCount}/${paidOverlap} shared paid models${avgSavingsPctWhenBCheaper ? ` (avg -${avgSavingsPctWhenBCheaper}%)` : ''}`;
    }
  } else if (paidOverlap > 0 && aCheaperCount === bCheaperCount) {
    pricingWinnerLabel = isZh
      ? `重叠模型价格基本持平（${paidOverlap} 款同测）`
      : `Parity across ${paidOverlap} shared paid models`;
  } else if (medianInputDiff.cheaper === 'a') {
    pricingWinnerLabel = isZh
      ? `${nameA} 中位输入价更低（低 ${medianInputDiff.savingsPct}%）`
      : `${nameA} lower median input (-${medianInputDiff.savingsPct}%)`;
  } else if (medianInputDiff.cheaper === 'b') {
    pricingWinnerLabel = isZh
      ? `${nameB} 中位输入价更低（低 ${medianInputDiff.savingsPct}%）`
      : `${nameB} lower median input (-${medianInputDiff.savingsPct}%)`;
  } else {
    pricingWinnerLabel = isZh ? '按目标模型单独核价' : 'Depends on target model';
  }

  const coverageWinnerLabel = isZh
    ? `${nameA} ${providerA.standardModelCount} 款 vs ${nameB} ${providerB.standardModelCount} 款${overlappingModels.length > 0 ? `（重叠 ${overlappingModels.length} 款）` : '（无重叠）'}`
    : `${providerA.standardModelCount} vs ${providerB.standardModelCount} models${overlappingModels.length > 0 ? ` (${overlappingModels.length} shared)` : ' (0 shared)'}`;

  const medianRateLabel = isZh
    ? `${fmtUsdShort(providerA.medianInputUsd, locale)} vs ${fmtUsdShort(providerB.medianInputUsd, locale)} / 1M 输入`
    : `${fmtUsdShort(providerA.medianInputUsd, locale)} vs ${fmtUsdShort(providerB.medianInputUsd, locale)} / 1M in`;

  let chinaPaymentLabel: string;
  if (sideA.chinaPayment.hasDirectAccess === true && sideB.chinaPayment.hasDirectAccess !== true) {
    chinaPaymentLabel = isZh
      ? `${nameA} 支持国内直连${sideA.chinaPayment.supportsCnyBilling ? '与人民币' : ''}`
      : `${nameA} offers China direct${sideA.chinaPayment.supportsCnyBilling ? ' & CNY' : ''}`;
  } else if (sideB.chinaPayment.hasDirectAccess === true && sideA.chinaPayment.hasDirectAccess !== true) {
    chinaPaymentLabel = isZh
      ? `${nameB} 支持国内直连${sideB.chinaPayment.supportsCnyBilling ? '与人民币' : ''}`
      : `${nameB} offers China direct${sideB.chinaPayment.supportsCnyBilling ? ' & CNY' : ''}`;
  } else if (sideA.chinaPayment.hasDirectAccess === true && sideB.chinaPayment.hasDirectAccess === true) {
    chinaPaymentLabel = isZh ? '两家均支持中国大陆直连' : 'Both support Mainland China access';
  } else {
    chinaPaymentLabel = isZh ? '均为国际美元渠道为主' : 'Both primarily global USD channels';
  }

  // Headline & summary
  let headline: string;
  if (paidOverlap > 0 && aCheaperCount > bCheaperCount) {
    headline = isZh
      ? `同模型比价 ${nameA} 更具价格优势（${aCheaperCount}/${paidOverlap} 款更便宜）`
      : `${nameA} beats ${nameB} on ${aCheaperCount} of ${paidOverlap} shared paid models`;
  } else if (paidOverlap > 0 && bCheaperCount > aCheaperCount) {
    headline = isZh
      ? `同模型比价 ${nameB} 更具价格优势（${bCheaperCount}/${paidOverlap} 款更便宜）`
      : `${nameB} beats ${nameA} on ${bCheaperCount} of ${paidOverlap} shared paid models`;
  } else if (providerA.standardModelCount !== providerB.standardModelCount) {
    const broader = providerA.standardModelCount > providerB.standardModelCount ? nameA : nameB;
    const broaderCount = Math.max(providerA.standardModelCount, providerB.standardModelCount);
    headline = isZh
      ? `${broader} 模型覆盖更广（收录 ${broaderCount} 款标准模型），按具体模型与计费币种选型`
      : `${broader} covers more standard models (${broaderCount}); choose by model lineup & billing`;
  } else {
    headline = isZh
      ? `${nameA} 与 ${nameB} 各有主打模型与渠道定位，建议按计费与地区直连需求决策`
      : `${nameA} vs ${nameB}: compare model lineups, median token rates, and regional billing`;
  }

  const summary = isZh
    ? `基于 aiplans.dev 实时收录的标准 Token 报价（不含 mini/nano/batch 变体与按次计费接口）：${nameA} 覆盖 ${providerA.standardModelCount} 款标准模型（付费中位输入/输出 ${fmtUsdShort(providerA.medianInputUsd, locale)} / ${fmtUsdShort(providerA.medianOutputUsd, locale)} 每百万 Token），${nameB} 覆盖 ${providerB.standardModelCount} 款标准模型（付费中位输入/输出 ${fmtUsdShort(providerB.medianInputUsd, locale)} / ${fmtUsdShort(providerB.medianOutputUsd, locale)} 每百万 Token）${overlappingModels.length > 0 ? `，两渠道共同托管 ${overlappingModels.length} 款模型` : '，两渠道当前无共同托管的重叠模型'}。`
    : `Based on live standard token-metered pricing indexed on aiplans.dev (excluding mini/nano/batch variants and per-request endpoints): ${nameA} lists ${providerA.standardModelCount} standard models (median paid ${fmtUsdShort(providerA.medianInputUsd, locale)} in / ${fmtUsdShort(providerA.medianOutputUsd, locale)} out per 1M) vs ${nameB}'s ${providerB.standardModelCount} models (median paid ${fmtUsdShort(providerB.medianInputUsd, locale)} in / ${fmtUsdShort(providerB.medianOutputUsd, locale)} out per 1M)${overlappingModels.length > 0 ? `, with ${overlappingModels.length} overlapping model(s) hosted on both platforms` : ', with zero overlapping models currently hosted on both'}.`;

  // 4 Data-driven bilingual FAQs (strictly 1:1 with FAQPage JSON-LD)
  const faqs: ProviderPairFaqItem[] = isZh
    ? [
        {
          question: `${nameA} 和 ${nameB} 哪个 API 价格更便宜？`,
          answer:
            paidOverlap > 0
              ? `在两渠道共同提供的 ${paidOverlap} 款标准付费模型中，按 80% 输入 + 20% 输出综合每百万 Token 成本对比：${nameA} 有 ${aCheaperCount} 款更便宜，${nameB} 有 ${bCheaperCount} 款更便宜${tieCount > 0 ? `，${tieCount} 款基本持平` : ''}。整体付费中位输入价分别为 ${fmtUsdShort(providerA.medianInputUsd, locale)}/1M 与 ${fmtUsdShort(providerB.medianInputUsd, locale)}/1M，具体应查看上方重叠模型表。`
              : `${nameA} 与 ${nameB} 当前收录的标准付费模型没有重叠，无法按同一模型直接对比单价。按各自付费目录中位数看，${nameA} 输入/输出中位价为 ${fmtUsdShort(providerA.medianInputUsd, locale)} / ${fmtUsdShort(providerA.medianOutputUsd, locale)} 每百万 Token，${nameB} 为 ${fmtUsdShort(providerB.medianInputUsd, locale)} / ${fmtUsdShort(providerB.medianOutputUsd, locale)} 每百万 Token。`,
        },
        {
          question: `${nameA} 与 ${nameB} 分别支持多少款模型，有多少重叠？`,
          answer: `按标准文本 LLM 计费口径统计，${nameA} 收录 ${providerA.standardModelCount} 款模型（其中 ${providerA.paidModelCount} 款付费${providerA.freeModelCount > 0 ? `、${providerA.freeModelCount} 款免费限流路由` : ''}），${nameB} 收录 ${providerB.standardModelCount} 款模型（其中 ${providerB.paidModelCount} 款付费${providerB.freeModelCount > 0 ? `、${providerB.freeModelCount} 款免费限流路由` : ''}）。两渠道当前共有 ${overlappingModels.length} 款共同托管的重叠模型。`,
        },
        {
          question: `中国大陆开发者调用 ${nameA} 和 ${nameB} 能否直连，支持支付宝或微信支付吗？`,
          answer: `${nameA}：${sideA.chinaPayment.accessLabel}，${sideA.chinaPayment.paymentLabel}。${nameB}：${sideB.chinaPayment.accessLabel}，${sideB.chinaPayment.paymentLabel}。实际支付方式与地区合规条款请以两家官方控制台结算页为准。`,
        },
        {
          question: `生产环境应该选 ${nameA} 还是 ${nameB}？`,
          answer: `${nameA} 属于${sideA.channelTypeLabel}，${nameB} 属于${sideB.channelTypeLabel}。如果你需要多模型统一入口与故障切换，优先考察覆盖模型更多、重叠模型单价更低的平台；如果看重国内低延迟直连、人民币发票或企业 SLA 合规，优先选择具备对应地区资质与计费币种的渠道。`,
        },
      ]
    : [
        {
          question: `Is ${nameA} or ${nameB} cheaper for LLM API calls?`,
          answer:
            paidOverlap > 0
              ? `Across ${paidOverlap} shared paid standard models (using an 80% input / 20% output blended USD/1M benchmark), ${nameA} is cheaper on ${aCheaperCount} model(s), ${nameB} is cheaper on ${bCheaperCount}${tieCount > 0 ? `, and ${tieCount} are tied` : ''}. Across their full paid catalogs, median input rates are ${fmtUsdShort(providerA.medianInputUsd, locale)}/1M vs ${fmtUsdShort(providerB.medianInputUsd, locale)}/1M.`
              : `${nameA} and ${nameB} currently share zero overlapping standard paid models, so pricing depends on which model family you need. Across their paid catalogs, ${nameA}'s median input/output rate is ${fmtUsdShort(providerA.medianInputUsd, locale)} / ${fmtUsdShort(providerA.medianOutputUsd, locale)} per 1M tokens vs ${fmtUsdShort(providerB.medianInputUsd, locale)} / ${fmtUsdShort(providerB.medianOutputUsd, locale)} for ${nameB}.`,
        },
        {
          question: `How many standard models do ${nameA} and ${nameB} host, and how many overlap?`,
          answer: `Counting standard token-metered text LLMs (excluding mini/nano/batch variants), ${nameA} lists ${providerA.standardModelCount} models (${providerA.paidModelCount} paid${providerA.freeModelCount > 0 ? `, ${providerA.freeModelCount} free-tier` : ''}) and ${nameB} lists ${providerB.standardModelCount} models (${providerB.paidModelCount} paid${providerB.freeModelCount > 0 ? `, ${providerB.freeModelCount} free-tier` : ''}). ${overlappingModels.length} model(s) are hosted on both platforms.`,
        },
        {
          question: `Do ${nameA} and ${nameB} support Mainland China direct access or CNY / Alipay / WeChat Pay?`,
          answer: `${nameA}: ${sideA.chinaPayment.accessLabel} (${sideA.chinaPayment.paymentLabel}). ${nameB}: ${sideB.chinaPayment.accessLabel} (${sideB.chinaPayment.paymentLabel}). Always confirm current checkout options and regional eligibility on each provider's billing page.`,
        },
        {
          question: `When should I pick ${nameA} over ${nameB} in production?`,
          answer: `${nameA} operates as a ${sideA.channelTypeLabel} while ${nameB} operates as a ${sideB.channelTypeLabel}. Pick the platform that hosts your target models at a lower effective blended token cost and matches your operational requirements — such as unified multi-model routing, enterprise cloud compliance, or local currency invoicing.`,
        },
      ];

  return {
    canonicalPair,
    sideA,
    sideB,
    overlappingModels,
    overlapSummary: {
      totalOverlap: overlappingModels.length,
      paidOverlap,
      aCheaperCount,
      bCheaperCount,
      tieCount,
      avgSavingsPctWhenACheaper,
      avgSavingsPctWhenBCheaper,
    },
    medianInputDiff,
    medianOutputDiff,
    verdict: {
      headline,
      summary,
      pricingWinnerLabel,
      coverageWinnerLabel,
      medianRateLabel,
      chinaPaymentLabel,
    },
    faqs,
  };
}
