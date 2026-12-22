import { formatPrice, type CurrencyCode } from './currency';
import { convertToUSD } from './currency-conversion';
import { describeEconomics, planEconomics, type EconomicsDisplay } from './plan-economics';
import { normalizePlanKind, planKindLabel, type PlanKind } from './plan-kinds';
import { isSupersededPlan } from './plan-lifecycle';
import type { ListedPlan } from './plans';
import { feeMultiple, QUOTA_LEADER_ROWS, type LeaderRow } from './quota-leaderboard';
import { currentPlanEstimates, tokenRange, type VerifiedQuotaEstimate } from './quota/estimates';
import type { Locale } from './seo';
import { derivePlanRegions, formatAvailableIn, sourcedChinaAccess } from './supported-regions';

export const SUBSCRIPTION_PAIR_SEPARATOR = '-vs-';
export const DEFAULT_PLAN_WHITELIST_MAX_PAIRS = 20;

const LEGACY_CLOSED_RE = /closed to new users|停止新用户订阅|不再面向新用户/i;

export interface ParsedSubscriptionPair {
  left: string;
  right: string;
  ordered: [string, string];
  canonicalPair: string;
  isCanonicalOrder: boolean;
}

export interface SubscriptionComparisonPair {
  pairSlug: string;
  slugA: string;
  slugB: string;
  planA: ListedPlan;
  planB: ListedPlan;
  intentScore: number;
  hasQuotaBench: boolean;
  isCrossProvider: boolean;
}

export interface QuotaBenchMatch {
  planLabel: string;
  measuredModel: string;
  measuredDate: string;
  monthlyMultipleLow: number;
  monthlyMultipleMid: number;
  monthlyMultipleHigh: number;
  monthlyUsdLow: number;
  monthlyUsdMid: number;
  monthlyUsdHigh: number;
  weeklyUsdMid: number | null;
  isDerivedFromWeek: boolean;
  isRough: boolean;
  anchor: string;
  note: { en: string; zh: string };
}

export interface PlanChinaAccessSummary {
  hasDirectAccess: boolean | null;
  isDomesticChinaProvider: boolean;
  supportsCnyBilling: boolean;
  availableInLabel: string | null;
  label: string;
  detail: string;
}

export interface PlanComparisonSide {
  plan: ListedPlan;
  displayName: string;
  providerName: string;
  providerSlug: string | null;
  planKind: PlanKind;
  planKindLabel: string;
  currency: CurrencyCode;
  monthlyPriceNative: number | null;
  monthlyPriceUsd: number | null;
  annualPriceNative: number | null;
  annualPriceUsd: number | null;
  annualSavingsPct: number | null;
  monthlyApiCreditUsd: number | null;
  includedModels: Array<{ id: number; name: string; slug: string; contextWindow: number | null }>;
  economics: EconomicsDisplay;
  quotaBench: QuotaBenchMatch | null;
  verifiedQuotaLabels: string[];
  chinaAccess: PlanChinaAccessSummary;
  isLegacyClosed: boolean;
}

export interface PlanPairFaqItem {
  question: string;
  answer: string;
}

export interface PlanPairComparison {
  canonicalPair: string;
  sideA: PlanComparisonSide;
  sideB: PlanComparisonSide;
  monthlyDiff: {
    cheaper: 'a' | 'b' | 'tie' | null;
    diffUsd: number | null;
    savingsPct: number | null;
  };
  annualDiff: {
    cheaper: 'a' | 'b' | 'tie' | null;
    diffUsd: number | null;
  };
  quotaBenchComparison: {
    hasAny: boolean;
    hasBoth: boolean;
    higherMultiple: 'a' | 'b' | 'tie' | null;
  };
  verdict: {
    headline: string;
    summary: string;
    priceWinnerLabel: string;
    quotaBenchLabel: string;
    modelsSummaryLabel: string;
    chinaAccessLabel: string;
  };
  faqs: PlanPairFaqItem[];
}

function compareSlugOrder(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function isValidPlanSlugPart(slug: string): boolean {
  if (!slug || slug.length > 90) return false;
  if (/\s|\//.test(slug)) return false;
  return true;
}

/** Deterministic alphabetical subscription pair slug: `<slugA>-vs-<slugB>` where slugA < slugB. */
export function canonicalSubscriptionPairSlug(slugA: string, slugB: string): string {
  const a = slugA.trim();
  const b = slugB.trim();
  const [first, second] = compareSlugOrder(a, b) <= 0 ? [a, b] : [b, a];
  return `${first}${SUBSCRIPTION_PAIR_SEPARATOR}${second}`;
}

/**
 * Parse `<left>-vs-<right>` into two subscription plan slugs and report
 * whether the order is already canonical. Checks every `-vs-` boundary against
 * `knownSlugs` when provided.
 */
export function parseSubscriptionPairSlug(
  rawPair: string,
  knownSlugs?: ReadonlySet<string>,
): ParsedSubscriptionPair | null {
  const pair = rawPair.trim();
  if (!pair || !pair.includes(SUBSCRIPTION_PAIR_SEPARATOR)) return null;

  const indices: number[] = [];
  let searchFrom = 0;
  while (searchFrom < pair.length) {
    const idx = pair.indexOf(SUBSCRIPTION_PAIR_SEPARATOR, searchFrom);
    if (idx === -1) break;
    indices.push(idx);
    searchFrom = idx + SUBSCRIPTION_PAIR_SEPARATOR.length;
  }

  let left: string | null = null;
  let right: string | null = null;

  if (knownSlugs && knownSlugs.size > 0) {
    for (const idx of indices) {
      const candidateLeft = pair.slice(0, idx);
      const candidateRight = pair.slice(idx + SUBSCRIPTION_PAIR_SEPARATOR.length);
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
    right = pair.slice(indices[0] + SUBSCRIPTION_PAIR_SEPARATOR.length);
  }

  if (!isValidPlanSlugPart(left) || !isValidPlanSlugPart(right) || left === right) {
    return null;
  }

  const ordered: [string, string] = compareSlugOrder(left, right) < 0 ? [left, right] : [right, left];
  const canonicalPair = `${ordered[0]}${SUBSCRIPTION_PAIR_SEPARATOR}${ordered[1]}`;
  return {
    left,
    right,
    ordered,
    canonicalPair,
    // Require exact match (no leading/trailing whitespace) so padded URLs 308 to canonical.
    isCanonicalOrder: rawPair === canonicalPair,
  };
}

export function isLegacyClosedPlan(plan: Pick<ListedPlan, 'notes'>): boolean {
  return LEGACY_CLOSED_RE.test(plan.notes ?? '');
}

/** True when a plan is an active paid subscription suitable for A vs B indexing. */
export function isEligibleComparisonPlan(plan: ListedPlan): boolean {
  if (!plan.slug || !plan.name) return false;
  if (isSupersededPlan(plan)) return false;
  if (plan.pricing_model !== 'subscription') return false;
  if (plan.is_contact_sales) return false;
  if (plan.price == null || !Number.isFinite(Number(plan.price)) || Number(plan.price) <= 0) {
    return false;
  }
  const kind = normalizePlanKind(typeof plan.plan_kind === 'string' ? plan.plan_kind : null);
  if (kind === 'api_tier' || kind === 'token_pack' || kind === 'creative') {
    return false;
  }
  return true;
}

export function planMonthlyPriceNative(plan: ListedPlan): number | null {
  if (plan.price == null || !Number.isFinite(Number(plan.price)) || Number(plan.price) <= 0) {
    return null;
  }
  const raw = Number(plan.price);
  if (plan.price_unit === 'per_year') return raw / 12;
  if (plan.price_unit === 'per_pack' && plan.pack_validity_days && plan.pack_validity_days > 0) {
    return (raw / plan.pack_validity_days) * 30;
  }
  return raw;
}

export function planMonthlyPriceUsd(plan: ListedPlan): number | null {
  const native = planMonthlyPriceNative(plan);
  if (native == null) return null;
  const currency = ((plan.currency || 'USD').toUpperCase() as CurrencyCode);
  const usd = convertToUSD(native, currency);
  return Number.isFinite(usd) && usd > 0 ? usd : null;
}

function summarizeLeaderRows(rows: readonly LeaderRow[], note: { en: string; zh: string }): QuotaBenchMatch | null {
  const monthlyRows = rows.filter((r) => r.window === 'month' && r.tierVerified);
  if (monthlyRows.length === 0) return null;

  const multiples = monthlyRows
    .map((r) => feeMultiple(r))
    .filter((m): m is { low: number; mid: number; high: number } => m !== null);
  if (multiples.length === 0) return null;

  const monthlyMultipleLow = Math.min(...multiples.map((m) => m.low));
  const monthlyMultipleHigh = Math.max(...multiples.map((m) => m.high));
  const monthlyMultipleMid = multiples.reduce((sum, m) => sum + m.mid, 0) / multiples.length;

  const monthlyUsdLow = Math.min(...monthlyRows.map((r) => r.usd.low));
  const monthlyUsdHigh = Math.max(...monthlyRows.map((r) => r.usd.high));
  const monthlyUsdMid = monthlyRows.reduce((sum, r) => sum + r.usd.mid, 0) / monthlyRows.length;

  const weeklyRows = rows.filter((r) => r.window === 'week' && r.tierVerified);
  const weeklyUsdMid = weeklyRows.length > 0
    ? weeklyRows.reduce((sum, r) => sum + r.usd.mid, 0) / weeklyRows.length
    : null;

  const primary = monthlyRows[0];
  return {
    planLabel: primary.plan,
    measuredModel: primary.model,
    measuredDate: primary.date,
    monthlyMultipleLow,
    monthlyMultipleMid,
    monthlyMultipleHigh,
    monthlyUsdLow,
    monthlyUsdMid,
    monthlyUsdHigh,
    weeklyUsdMid,
    isDerivedFromWeek: monthlyRows.every((r) => Boolean(r.derivedFromWeek)),
    isRough: monthlyRows.some((r) => r.rough),
    anchor: primary.anchor,
    note,
  };
}

/**
 * Conservatively match a catalog subscription plan to first-party quota-bench
 * measurements. Never extrapolates measurements across sibling tiers.
 */
export function matchQuotaBenchForPlan(plan: ListedPlan): QuotaBenchMatch | null {
  const slug = plan.slug.trim().toLowerCase();
  const providerSlug = (plan.provider?.slug ?? '').trim().toLowerCase();
  const tokens = slug.replace(/[-_]/g, ' ');

  if (slug === 'claude-pro') {
    const rows = QUOTA_LEADER_ROWS.filter((r) => r.id.startsWith('claude-pro-'));
    return summarizeLeaderRows(rows, {
      en: 'x2v measured Claude Pro ($20) weekly Opus 5.5 quota across output-heavy and agentic workloads; monthly is weekly × 4.35 (rough estimate, not an official allowance).',
      zh: 'x2v 实测 Claude Pro（$20）在输出为主与 Agent 两种负载下的 Opus 5.5 周额度，月额度按周 × 4.35 粗估，非 Anthropic 官方承诺额度。',
    });
  }

  if (slug === 'chatgpt-pro-200' || slug === 'chatgpt-pro') {
    const rows = QUOTA_LEADER_ROWS.filter((r) => r.id.startsWith('codex-pro-'));
    return summarizeLeaderRows(rows, {
      en: 'x2v measured ChatGPT Pro 200 (Codex) weekly gpt-6-astra quota (≈ $1,222/wk); monthly is weekly × 4.35 (rough). Applies only to Pro 200, not Pro 100/500.',
      zh: 'x2v 实测 ChatGPT Pro 200（Codex）gpt-6-astra 周额度（约 $1,222/周），月额度按周 × 4.35 粗估。仅适用于 Pro 200，不适用于 Pro 100/500。',
    });
  }

  if (slug === 'google-ai-ultra-5x') {
    const rows = QUOTA_LEADER_ROWS.filter((r) => r.id.startsWith('google-ai-ultra-5x-'));
    return summarizeLeaderRows(rows, {
      en: 'x2v measured Google AI Ultra (5x) ($99.99/mo) Antigravity Gemini shared pool across 5h and weekly windows: gemini-4-neon ≈ $600/wk ($150/5h, 26×) vs gemini-4-carbon ≈ $200/wk ($50/5h, 8.7×); shared pool, non-additive, excludes separate Claude/GPT pool.',
      zh: 'x2v 实测 Google AI Ultra (5x)（$99.99/月）Antigravity Gemini 共享池 5 小时与周额度：gemini-4-neon 约 $600/周（$150/5h，26×）、gemini-4-carbon 约 $200/周（$50/5h，8.7×）；同池不可相加，不含独立 Claude/GPT 池。',
    });
  }

  if (slug === 'x-subscription-ultra') {
    const rows = QUOTA_LEADER_ROWS.filter((r) => r.id.startsWith('x-ultra-'));
    return summarizeLeaderRows(rows, {
      en: 'x2v measured X Subscription Ultra ($200) shared weekly pool on grok-4.7-medium via Cursor CLI (≈ $1,500/wk ±25%); monthly is weekly × 4.35 (rough).',
      zh: 'x2v 实测 X Subscription Ultra（$200）在 Cursor CLI 调用 grok-4.7-medium 的共享周额度（约 $1,500/周 ±25%），月额度按周 × 4.35 粗估。',
    });
  }

  const isVolcengine =
    slug === 'seed-pro'
    || slug.includes('volcengine')
    || slug.includes('volc-coding')
    || providerSlug === 'seed'
    || providerSlug.includes('volcengine')
    || providerSlug.includes('doubao')
    || providerSlug.includes('ark');
  if (
    isVolcengine
    && (slug === 'seed-pro' || /\bpro\b/.test(tokens))
    && !/\b(lite|max|ultra|free|enterprise)\b/.test(tokens)
  ) {
    const rows = QUOTA_LEADER_ROWS.filter((r) => r.id.startsWith('volcengine-pro-'));
    return summarizeLeaderRows(rows, {
      en: 'x2v natively measured Volcengine Coding Plan Pro (CNY 200/mo) across 5h, weekly, and monthly windows on kimi-k3 (monthly window is a rough estimate).',
      zh: 'x2v 对火山方舟 Coding Plan Pro（¥200/月）的 5 小时、周、月三窗口分别实测 kimi-k3 额度（月窗口为粗估，非跨模型通用上限）。',
    });
  }

  if (
    (slug === 'cursor-ultra' || slug === 'cursor-ultra-legacy')
    && (isLegacyClosedPlan(plan) || slug.includes('legacy'))
  ) {
    const rows = QUOTA_LEADER_ROWS.filter((r) => r.id.startsWith('cursor-legacy-'));
    return summarizeLeaderRows(rows, {
      en: 'Pool 1 (Cursor Models, composer-2.5) conditional rough estimate only ÷ $200 legacy Ultra fee; excludes Pool 2 Other Models and Pool 3 Grok Bot.',
      zh: '仅含旧套餐 Ultra 池① Cursor Models（composer-2.5）条件粗估 ÷ $200 月费，不含池② Other Models 与池③ Grok Bot。',
    });
  }

  return null;
}

type PlanSlotId =
  | 'chatgpt-plus'
  | 'claude-pro'
  | 'gemini-pro'
  | 'chatgpt-pro-200'
  | 'claude-max-5x'
  | 'claude-max-20x'
  | 'x-premium'
  | 'x-super'
  | 'x-ultra'
  | 'copilot-pro'
  | 'copilot-pro-plus'
  | 'glm-coding-pro'
  | 'glm-coding-lite'
  | 'aliyun-coding-pro'
  | 'volcengine-pro'
  | 'kimi-pro'
  | 'minimax-plus'
  | 'le-chat-pro'
  | 'google-ultra'
  | 'z-ai-pro';

interface PlanSlotRule {
  id: PlanSlotId;
  exactSlugs: readonly string[];
  match?: (plan: ListedPlan) => boolean;
}

const PLAN_SLOT_RULES: readonly PlanSlotRule[] = [
  { id: 'chatgpt-plus', exactSlugs: ['chatgpt-plus'] },
  { id: 'claude-pro', exactSlugs: ['claude-pro'] },
  { id: 'gemini-pro', exactSlugs: ['gemini-advanced', 'google-ai-pro'] },
  { id: 'chatgpt-pro-200', exactSlugs: ['chatgpt-pro-200', 'chatgpt-pro'] },
  { id: 'claude-max-5x', exactSlugs: ['claude-max-5x', 'claude-max'] },
  { id: 'claude-max-20x', exactSlugs: ['claude-max-20x'] },
  { id: 'x-premium', exactSlugs: ['x-subscription-premium'] },
  { id: 'x-super', exactSlugs: ['x-subscription-super'] },
  { id: 'x-ultra', exactSlugs: ['x-subscription-ultra'] },
  { id: 'copilot-pro', exactSlugs: ['copilot-pro', 'github-copilot-pro'] },
  { id: 'copilot-pro-plus', exactSlugs: ['copilot-pro-plus', 'github-copilot-pro-plus'] },
  { id: 'glm-coding-pro', exactSlugs: ['glm-coding-pro'] },
  { id: 'glm-coding-lite', exactSlugs: ['glm-coding-lite'] },
  { id: 'aliyun-coding-pro', exactSlugs: ['aliyun-bailian-coding-pro'] },
  {
    id: 'volcengine-pro',
    exactSlugs: ['seed-pro', 'volcengine-coding-pro', 'volcengine-coding-plan-pro', 'volcengine-pro'],
    match: (p) => {
      const slug = p.slug.toLowerCase();
      const prov = (p.provider?.slug ?? '').toLowerCase();
      const tokens = slug.replace(/[-_]/g, ' ');
      return (slug.includes('volcengine') || prov === 'seed' || prov.includes('volcengine') || prov.includes('ark') || prov.includes('doubao'))
        && /\bpro\b/.test(tokens)
        && !/\b(lite|max|ultra|free|enterprise)\b/.test(tokens);
    },
  },
  { id: 'kimi-pro', exactSlugs: ['kimi-pro', 'kimi-max'] },
  { id: 'minimax-plus', exactSlugs: ['minimax-token-plus', 'minimax-token-max', 'minimax-global-plus'] },
  { id: 'le-chat-pro', exactSlugs: ['le-chat-pro'] },
  { id: 'google-ultra', exactSlugs: ['google-ai-ultra-20x', 'google-ai-ultra', 'google-ai-ultra-5x'] },
  { id: 'z-ai-pro', exactSlugs: ['z-ai-pro'] },
];

/** Ordered high-search-intent subscription pairs (top 20+ curated duels). */
const CURATED_PLAN_BLUEPRINTS: readonly (readonly [PlanSlotId, PlanSlotId, number])[] = [
  ['chatgpt-plus', 'claude-pro', 100],
  ['chatgpt-pro-200', 'claude-max-20x', 98],
  ['chatgpt-pro-200', 'x-ultra', 97],
  ['claude-max-20x', 'x-ultra', 96],
  ['chatgpt-plus', 'gemini-pro', 95],
  ['claude-pro', 'gemini-pro', 94],
  ['claude-pro', 'x-premium', 93],
  ['claude-pro', 'copilot-pro', 92],
  ['chatgpt-plus', 'copilot-pro', 91],
  ['claude-max-5x', 'x-super', 90],
  ['claude-pro', 'claude-max-5x', 89],
  ['chatgpt-plus', 'chatgpt-pro-200', 88],
  ['copilot-pro-plus', 'x-premium', 87],
  ['copilot-pro', 'copilot-pro-plus', 86],
  ['glm-coding-pro', 'aliyun-coding-pro', 85],
  ['glm-coding-pro', 'volcengine-pro', 84],
  ['aliyun-coding-pro', 'volcengine-pro', 83],
  ['claude-pro', 'volcengine-pro', 82],
  ['kimi-pro', 'glm-coding-pro', 81],
  ['chatgpt-pro-200', 'google-ultra', 80],
  ['claude-pro', 'le-chat-pro', 79],
  ['glm-coding-pro', 'z-ai-pro', 78],
  ['glm-coding-lite', 'glm-coding-pro', 77],
  ['minimax-plus', 'glm-coding-pro', 76],
];

function resolvePlanSlot(rule: PlanSlotRule, activePlans: readonly ListedPlan[]): ListedPlan | undefined {
  for (const exact of rule.exactSlugs) {
    const found = activePlans.find((plan) => plan.slug.toLowerCase() === exact);
    if (found) return found;
  }
  if (rule.match) {
    return activePlans.find(rule.match);
  }
  return undefined;
}

function planDisplayName(plan: ListedPlan): string {
  const providerName = plan.provider?.name?.trim();
  const name = plan.name.trim();
  if (!providerName) return name;
  const lowerName = name.toLowerCase();
  const lowerProvider = providerName.toLowerCase().split(/\s|\(/)[0];
  if (lowerProvider && lowerName.includes(lowerProvider)) return name;
  if (/chatgpt|claude|gemini|copilot|cursor|grok|kimi|minimax|le chat|glm|volcengine|qwen/i.test(name)) {
    return name;
  }
  return `${providerName} ${name}`;
}

/**
 * Generate a deterministic whitelist of 15–20 high-search-intent subscription
 * pairs from real catalog plans. Never invents plans or prices.
 */
export function generateWhitelistPlanPairs(
  plans: readonly ListedPlan[],
  options?: { maxPairs?: number },
): SubscriptionComparisonPair[] {
  const maxPairs = Math.max(1, options?.maxPairs ?? DEFAULT_PLAN_WHITELIST_MAX_PAIRS);
  const activePlans = plans.filter((plan) => isEligibleComparisonPlan(plan) && !isLegacyClosedPlan(plan));
  if (activePlans.length < 2) return [];

  const resolvedSlots = new Map<PlanSlotId, ListedPlan>();
  for (const rule of PLAN_SLOT_RULES) {
    const match = resolvePlanSlot(rule, activePlans);
    if (match) resolvedSlots.set(rule.id, match);
  }

  const pairs: SubscriptionComparisonPair[] = [];
  const seen = new Set<string>();

  const addPair = (plan1: ListedPlan, plan2: ListedPlan, intentScore: number) => {
    if (plan1.slug === plan2.slug) return;
    const [planA, planB] = compareSlugOrder(plan1.slug, plan2.slug) < 0 ? [plan1, plan2] : [plan2, plan1];
    const pairSlug = `${planA.slug}${SUBSCRIPTION_PAIR_SEPARATOR}${planB.slug}`;
    if (seen.has(pairSlug)) return;
    seen.add(pairSlug);
    const hasQuotaBench = Boolean(matchQuotaBenchForPlan(planA) || matchQuotaBenchForPlan(planB));
    const isCrossProvider = (planA.provider?.slug ?? planA.provider_id) !== (planB.provider?.slug ?? planB.provider_id);
    pairs.push({
      pairSlug,
      slugA: planA.slug,
      slugB: planB.slug,
      planA,
      planB,
      intentScore: intentScore + (hasQuotaBench ? 5 : 0),
      hasQuotaBench,
      isCrossProvider,
    });
  };

  // Evaluate all curated blueprints before sorting & slicing so quota-bench
  // bonuses rank accurately across the full candidate set.
  for (const [slotA, slotB, score] of CURATED_PLAN_BLUEPRINTS) {
    const planA = resolvedSlots.get(slotA);
    const planB = resolvedSlots.get(slotB);
    if (planA && planB) {
      addPair(planA, planB, score);
    }
  }

  // Deterministic backfill from remaining official active plans of the same plan_kind
  if (pairs.length < maxPairs) {
    const ranked = [...activePlans].sort((a, b) => {
      const benchDiff = Number(Boolean(matchQuotaBenchForPlan(b))) - Number(Boolean(matchQuotaBenchForPlan(a)));
      if (benchDiff !== 0) return benchDiff;
      const officialDiff = Number(Boolean(b.is_official)) - Number(Boolean(a.is_official));
      if (officialDiff !== 0) return officialDiff;
      const modelDiff = (b.models?.length ?? 0) - (a.models?.length ?? 0);
      if (modelDiff !== 0) return modelDiff;
      return compareSlugOrder(a.slug, b.slug);
    }).slice(0, 14);

    for (let i = 0; i < ranked.length && pairs.length < maxPairs; i++) {
      for (let j = i + 1; j < ranked.length && pairs.length < maxPairs; j++) {
        const p1 = ranked[i];
        const p2 = ranked[j];
        const kind1 = normalizePlanKind(typeof p1.plan_kind === 'string' ? p1.plan_kind : null);
        const kind2 = normalizePlanKind(typeof p2.plan_kind === 'string' ? p2.plan_kind : null);
        const crossProvider = (p1.provider?.slug ?? p1.provider_id) !== (p2.provider?.slug ?? p2.provider_id);
        if (kind1 !== kind2 || !crossProvider) continue;
        addPair(p1, p2, 50);
      }
    }
  }

  return pairs
    .sort((a, b) => b.intentScore - a.intentScore || compareSlugOrder(a.pairSlug, b.pairSlug))
    .slice(0, maxPairs);
}

export function getRelatedPlanPairs(
  planSlugs: string | readonly string[],
  plans: readonly ListedPlan[],
  options?: {
    excludePairSlug?: string;
    limit?: number;
    whitelistPairs?: readonly SubscriptionComparisonPair[];
  },
): SubscriptionComparisonPair[] {
  const limit = Math.max(1, options?.limit ?? 6);
  const targets = new Set(Array.isArray(planSlugs) ? planSlugs : [planSlugs]);
  const whitelist = options?.whitelistPairs ?? generateWhitelistPlanPairs(plans);
  const direct = whitelist.filter(
    (pair) =>
      pair.pairSlug !== options?.excludePairSlug
      && (targets.has(pair.slugA) || targets.has(pair.slugB)),
  );
  if (direct.length >= limit) return direct.slice(0, limit);

  const rest = whitelist.filter(
    (pair) => pair.pairSlug !== options?.excludePairSlug && !direct.some((d) => d.pairSlug === pair.pairSlug),
  );
  return [...direct, ...rest].slice(0, limit);
}

function summarizePlanChinaAccess(plan: ListedPlan, locale: Locale): PlanChinaAccessSummary {
  const isZh = locale === 'zh';
  const evidence = derivePlanRegions(plan, plan.provider);
  const access = sourcedChinaAccess(evidence);
  const isDomesticChinaProvider = plan.provider?.region === 'china';
  const currency = (plan.currency || 'USD').toUpperCase();
  const supportsCnyBilling = currency === 'CNY';
  const availableInLabel = formatAvailableIn(evidence, { locale });

  if (access === true || (access === null && isDomesticChinaProvider)) {
    return {
      hasDirectAccess: true,
      isDomesticChinaProvider,
      supportsCnyBilling,
      availableInLabel,
      label: isZh
        ? (supportsCnyBilling ? '支持中国大陆直连 · 人民币计费' : '支持中国大陆访问')
        : (supportsCnyBilling ? 'China direct · CNY billing' : 'China accessible'),
      detail: isZh
        ? (supportsCnyBilling
            ? '国内站人民币标价，通常支持支付宝/微信等本地支付方式（以官方结算页为准）。'
            : '有官方来源确认支持中国大陆地区访问，具体支付方式以官方结算页为准。')
        : (supportsCnyBilling
            ? 'Mainland China service billed in CNY with local payment methods (verify exact checkout options on vendor site).'
            : 'Official region evidence includes mainland China; check supported checkout cards on vendor site.'),
    };
  }

  if (access === false) {
    return {
      hasDirectAccess: false,
      isDomesticChinaProvider,
      supportsCnyBilling,
      availableInLabel,
      label: isZh ? '官方不支持中国大陆直连' : 'Not officially supported in Mainland China',
      detail: isZh
        ? `依据官方支持地区核验结果，该套餐不在中国大陆直接提供服务，通常需要海外支付方式（国际信用卡/Apple Pay 等）。${availableInLabel ? `官方支持范围：${availableInLabel}。` : ''}`
        : `Official supported-region documentation excludes mainland China; international billing methods are required.${availableInLabel ? ` Supported scope: ${availableInLabel}.` : ''}`,
    };
  }

  return {
    hasDirectAccess: null,
    isDomesticChinaProvider,
    supportsCnyBilling,
    availableInLabel,
    label: isZh ? '国际渠道（地区支持待核验）' : 'Global channel (CN support unverified)',
    detail: isZh
      ? `该套餐以 ${currency} 标价，暂未收录官方中国大陆支持地区说明；订阅前请在官方页面核对地区与支付卡要求。`
      : `Listed in ${currency} without an audited China region statement; verify regional eligibility and card requirements on the vendor page.`,
  };
}

function buildPlanSide(
  plan: ListedPlan,
  locale: Locale,
  lookup: (slug: string) => ListedPlan | undefined,
  quotaEstimates: VerifiedQuotaEstimate[],
): PlanComparisonSide {
  const planKind = normalizePlanKind(typeof plan.plan_kind === 'string' ? plan.plan_kind : null);
  const currency = ((plan.currency || 'USD').toUpperCase() as CurrencyCode);
  const monthlyPriceNative = planMonthlyPriceNative(plan);
  const monthlyPriceUsd = planMonthlyPriceUsd(plan);

  const annualPriceNative =
    plan.annual_price != null && Number.isFinite(Number(plan.annual_price)) && Number(plan.annual_price) > 0
      ? Number(plan.annual_price)
      : null;
  const annualPriceUsd = annualPriceNative != null ? convertToUSD(annualPriceNative, currency) : null;
  const annualSavingsPct =
    annualPriceNative != null && monthlyPriceNative != null && monthlyPriceNative > 0
      ? Math.round(((monthlyPriceNative * 12 - annualPriceNative) / (monthlyPriceNative * 12)) * 100)
      : null;

  const monthlyApiCreditUsd =
    typeof plan.monthly_api_credit_usd === 'number' && Number.isFinite(plan.monthly_api_credit_usd) && plan.monthly_api_credit_usd > 0
      ? plan.monthly_api_credit_usd
      : null;

  const seenModelSlugs = new Set<string>();
  const includedModels = (plan.models ?? [])
    .filter((model) => {
      if (!model.slug || seenModelSlugs.has(model.slug)) return false;
      seenModelSlugs.add(model.slug);
      return true;
    })
    .map((model) => ({
      id: model.id,
      name: model.name,
      slug: model.slug,
      contextWindow: model.context_window ?? null,
    }));

  const economics = describeEconomics(planEconomics(plan, lookup), locale);
  const quotaBench = matchQuotaBenchForPlan(plan);
  const verifiedQuotaLabels = currentPlanEstimates(quotaEstimates, plan.slug)
    .map((estimate) => {
      const formatted = tokenRange(estimate, locale, estimate.window === 'monthly');
      if (!formatted) return null;
      const modelPrefix = estimate.servedModel ? `${estimate.servedModel}: ` : '';
      return `${modelPrefix}${formatted} (${estimate.window})`;
    })
    .filter((label): label is string => Boolean(label));

  return {
    plan,
    displayName: planDisplayName(plan),
    providerName: plan.provider?.name ?? (locale === 'zh' ? '未知供应商' : 'Unknown provider'),
    providerSlug: plan.provider?.slug ?? null,
    planKind,
    planKindLabel: planKindLabel(planKind, locale),
    currency,
    monthlyPriceNative,
    monthlyPriceUsd,
    annualPriceNative,
    annualPriceUsd,
    annualSavingsPct: annualSavingsPct != null && annualSavingsPct > 0 ? annualSavingsPct : null,
    monthlyApiCreditUsd,
    includedModels,
    economics,
    quotaBench,
    verifiedQuotaLabels,
    chinaAccess: summarizePlanChinaAccess(plan, locale),
    isLegacyClosed: isLegacyClosedPlan(plan),
  };
}

function fmtUsd(value: number | null, locale: Locale): string {
  if (value == null) return '—';
  return formatPrice(value, 'USD', locale);
}

function fmtMultiple(low: number, high: number, mid: number): string {
  const fmt = (n: number) => (n >= 10 ? `${Math.round(n)}×` : `${n.toFixed(1)}×`);
  if (Math.round(low) === Math.round(high)) return `≈ ${fmt(mid)}`;
  return `≈ ${fmt(low)}–${fmt(high)}`;
}

/**
 * Build a complete factual A vs B subscription plan comparison grounded strictly
 * in database plan rows, vendor-published quotas, and quota-bench measurements.
 */
export function buildPlanPairComparison(
  planA: ListedPlan,
  planB: ListedPlan,
  locale: Locale,
  options?: {
    allPlans?: readonly ListedPlan[];
    quotaEstimates?: VerifiedQuotaEstimate[];
  },
): PlanPairComparison {
  const isZh = locale === 'zh';
  const bySlug = new Map<string, ListedPlan>();
  for (const plan of options?.allPlans ?? []) bySlug.set(plan.slug, plan);
  bySlug.set(planA.slug, planA);
  bySlug.set(planB.slug, planB);
  const lookup = (slug: string) => bySlug.get(slug);
  const quotaEstimates = options?.quotaEstimates ?? [];

  const sideA = buildPlanSide(planA, locale, lookup, quotaEstimates);
  const sideB = buildPlanSide(planB, locale, lookup, quotaEstimates);

  let cheaperMonthly: 'a' | 'b' | 'tie' | null = null;
  let diffUsd: number | null = null;
  let savingsPct: number | null = null;
  if (sideA.monthlyPriceUsd != null && sideB.monthlyPriceUsd != null) {
    diffUsd = Math.abs(sideA.monthlyPriceUsd - sideB.monthlyPriceUsd);
    if (diffUsd < 0.05) {
      cheaperMonthly = 'tie';
      savingsPct = 0;
    } else if (sideA.monthlyPriceUsd < sideB.monthlyPriceUsd) {
      cheaperMonthly = 'a';
      savingsPct = Math.round((diffUsd / sideB.monthlyPriceUsd) * 100);
    } else {
      cheaperMonthly = 'b';
      savingsPct = Math.round((diffUsd / sideA.monthlyPriceUsd) * 100);
    }
  }

  let cheaperAnnual: 'a' | 'b' | 'tie' | null = null;
  let annualDiffUsd: number | null = null;
  if (sideA.annualPriceUsd != null && sideB.annualPriceUsd != null) {
    annualDiffUsd = Math.abs(sideA.annualPriceUsd - sideB.annualPriceUsd);
    if (annualDiffUsd < 1) {
      cheaperAnnual = 'tie';
    } else {
      cheaperAnnual = sideA.annualPriceUsd < sideB.annualPriceUsd ? 'a' : 'b';
    }
  }

  const hasAnyBench = Boolean(sideA.quotaBench || sideB.quotaBench);
  const hasBothBench = Boolean(sideA.quotaBench && sideB.quotaBench);
  let higherMultiple: 'a' | 'b' | 'tie' | null = null;
  if (sideA.quotaBench && sideB.quotaBench) {
    const delta = sideA.quotaBench.monthlyMultipleMid - sideB.quotaBench.monthlyMultipleMid;
    if (Math.abs(delta) < 1) higherMultiple = 'tie';
    else higherMultiple = delta > 0 ? 'a' : 'b';
  }

  const priceWinnerLabel =
    cheaperMonthly === 'a'
      ? (isZh ? `${sideA.displayName} 月费更低（省 ${savingsPct}%）` : `${sideA.displayName} costs ${savingsPct}% less/mo`)
      : cheaperMonthly === 'b'
        ? (isZh ? `${sideB.displayName} 月费更低（省 ${savingsPct}%）` : `${sideB.displayName} costs ${savingsPct}% less/mo`)
        : cheaperMonthly === 'tie'
          ? (isZh ? `同价位（约 ${fmtUsd(sideA.monthlyPriceUsd, locale)}/月）` : `Same monthly price (~${fmtUsd(sideA.monthlyPriceUsd, locale)}/mo)`)
          : (isZh ? '以官方订阅页为准' : 'Check official checkout');

  let quotaBenchLabel: string;
  if (sideA.quotaBench && sideB.quotaBench) {
    const mA = fmtMultiple(sideA.quotaBench.monthlyMultipleLow, sideA.quotaBench.monthlyMultipleHigh, sideA.quotaBench.monthlyMultipleMid);
    const mB = fmtMultiple(sideB.quotaBench.monthlyMultipleLow, sideB.quotaBench.monthlyMultipleHigh, sideB.quotaBench.monthlyMultipleMid);
    quotaBenchLabel = isZh
      ? `${sideA.displayName} ${mA} vs ${sideB.displayName} ${mB}`
      : `${sideA.displayName} ${mA} vs ${sideB.displayName} ${mB}`;
  } else if (sideA.quotaBench) {
    const mA = fmtMultiple(sideA.quotaBench.monthlyMultipleLow, sideA.quotaBench.monthlyMultipleHigh, sideA.quotaBench.monthlyMultipleMid);
    quotaBenchLabel = isZh
      ? `${sideA.displayName} 实测 ${mA}（${sideB.displayName} 暂无实测）`
      : `${sideA.displayName} measured ${mA} (${sideB.displayName} unmeasured)`;
  } else if (sideB.quotaBench) {
    const mB = fmtMultiple(sideB.quotaBench.monthlyMultipleLow, sideB.quotaBench.monthlyMultipleHigh, sideB.quotaBench.monthlyMultipleMid);
    quotaBenchLabel = isZh
      ? `${sideB.displayName} 实测 ${mB}（${sideA.displayName} 暂无实测）`
      : `${sideB.displayName} measured ${mB} (${sideA.displayName} unmeasured)`;
  } else {
    quotaBenchLabel = isZh ? '均暂无 quota-bench 实测倍数' : 'No quota-bench multiples yet';
  }

  const modelsSummaryLabel = isZh
    ? `${sideA.includedModels.length} 款 vs ${sideB.includedModels.length} 款收录模型`
    : `${sideA.includedModels.length} vs ${sideB.includedModels.length} tracked models`;

  const chinaAccessLabel =
    sideA.chinaAccess.hasDirectAccess === true && sideB.chinaAccess.hasDirectAccess !== true
      ? (isZh ? `${sideA.displayName} 支持中国大陆直连` : `${sideA.displayName} supports China direct access`)
      : sideB.chinaAccess.hasDirectAccess === true && sideA.chinaAccess.hasDirectAccess !== true
        ? (isZh ? `${sideB.displayName} 支持中国大陆直连` : `${sideB.displayName} supports China direct access`)
        : sideA.chinaAccess.hasDirectAccess === true && sideB.chinaAccess.hasDirectAccess === true
          ? (isZh ? '两者均支持中国大陆直连' : 'Both support mainland China access')
          : (isZh ? '均为国际渠道订阅' : 'Both are international subscriptions');

  const headline = isZh
    ? cheaperMonthly === 'tie'
      ? `${sideA.displayName} 与 ${sideB.displayName} 月费持平，核心差异在于模型阵容与实测额度`
      : `${priceWinnerLabel}；${hasAnyBench ? `结合 quota-bench 实测：${quotaBenchLabel}` : '按主力模型与额度机制按需选型'}`
    : cheaperMonthly === 'tie'
      ? `${sideA.displayName} and ${sideB.displayName} share the same monthly price—compare models & measured quota`
      : `${priceWinnerLabel}; ${hasAnyBench ? `quota-bench: ${quotaBenchLabel}` : 'choose by flagship models & quota rules'}`;

  const summary = isZh
    ? `${sideA.displayName}（${sideA.providerName}）月费约 ${fmtUsd(sideA.monthlyPriceUsd, 'zh')}，${sideB.displayName}（${sideB.providerName}）月费约 ${fmtUsd(sideB.monthlyPriceUsd, 'zh')}。${
      sideA.monthlyApiCreditUsd || sideB.monthlyApiCreditUsd
        ? `附赠月度 API 额度：${sideA.monthlyApiCreditUsd ? `${sideA.displayName} 含 $${sideA.monthlyApiCreditUsd}` : `${sideA.displayName} 无`}，${sideB.monthlyApiCreditUsd ? `${sideB.displayName} 含 $${sideB.monthlyApiCreditUsd}` : `${sideB.displayName} 无`}。`
        : ''
    }${chinaAccessLabel}。`
    : `${sideA.displayName} (${sideA.providerName}) is ~${fmtUsd(sideA.monthlyPriceUsd, 'en')}/mo versus ${sideB.displayName} (${sideB.providerName}) at ~${fmtUsd(sideB.monthlyPriceUsd, 'en')}/mo. ${
      sideA.monthlyApiCreditUsd || sideB.monthlyApiCreditUsd
        ? `Included monthly API credits: ${sideA.monthlyApiCreditUsd ? `$${sideA.monthlyApiCreditUsd} on ${sideA.displayName}` : `none on ${sideA.displayName}`}, ${sideB.monthlyApiCreditUsd ? `$${sideB.monthlyApiCreditUsd} on ${sideB.displayName}` : `none on ${sideB.displayName}`}. `
        : ''
    }${chinaAccessLabel}.`;

  const faqs: PlanPairFaqItem[] = [
    {
      question: isZh
        ? `${sideA.displayName} 和 ${sideB.displayName} 月费与年付差多少？`
        : `How do ${sideA.displayName} and ${sideB.displayName} compare on monthly and annual pricing?`,
      answer: isZh
        ? `${sideA.displayName} 标价为 ${sideA.monthlyPriceNative != null ? formatPrice(sideA.monthlyPriceNative, sideA.currency, 'zh') : '—'}/月（折合 ${fmtUsd(sideA.monthlyPriceUsd, 'zh')}），${sideB.displayName} 为 ${sideB.monthlyPriceNative != null ? formatPrice(sideB.monthlyPriceNative, sideB.currency, 'zh') : '—'}/月（折合 ${fmtUsd(sideB.monthlyPriceUsd, 'zh')}）。${
          cheaperMonthly === 'tie'
            ? '两者月费基本持平。'
            : diffUsd != null && savingsPct != null
              ? `两者月费相差约 ${fmtUsd(diffUsd, 'zh')}（约 ${savingsPct}%）。`
              : ''
        }${
          sideA.annualPriceNative || sideB.annualPriceNative
            ? `年付方面：${sideA.annualPriceNative ? `${sideA.displayName} 年付 ${formatPrice(sideA.annualPriceNative, sideA.currency, 'zh')}${sideA.annualSavingsPct ? `（省约 ${sideA.annualSavingsPct}%）` : ''}` : `${sideA.displayName} 未公布年付优惠`}；${sideB.annualPriceNative ? `${sideB.displayName} 年付 ${formatPrice(sideB.annualPriceNative, sideB.currency, 'zh')}${sideB.annualSavingsPct ? `（省约 ${sideB.annualSavingsPct}%）` : ''}` : `${sideB.displayName} 未公布年付优惠`}。`
            : '当前两者均以按月订阅价格为基准，实际优惠以官方结账页为准。'
        }`
        : `${sideA.displayName} is listed at ${sideA.monthlyPriceNative != null ? formatPrice(sideA.monthlyPriceNative, sideA.currency, 'en') : '—'}/mo (~${fmtUsd(sideA.monthlyPriceUsd, 'en')}) versus ${sideB.displayName} at ${sideB.monthlyPriceNative != null ? formatPrice(sideB.monthlyPriceNative, sideB.currency, 'en') : '—'}/mo (~${fmtUsd(sideB.monthlyPriceUsd, 'en')}). ${
          cheaperMonthly === 'tie'
            ? 'Both plans sit at essentially the same monthly price.'
            : diffUsd != null && savingsPct != null
              ? `That is a difference of roughly ${fmtUsd(diffUsd, 'en')}/mo (${savingsPct}%).`
              : ''
        } ${
          sideA.annualPriceNative || sideB.annualPriceNative
            ? `Annual billing: ${sideA.annualPriceNative ? `${sideA.displayName} is ${formatPrice(sideA.annualPriceNative, sideA.currency, 'en')}/yr${sideA.annualSavingsPct ? ` (~${sideA.annualSavingsPct}% off)` : ''}` : `no published annual discount for ${sideA.displayName}`}; ${sideB.annualPriceNative ? `${sideB.displayName} is ${formatPrice(sideB.annualPriceNative, sideB.currency, 'en')}/yr${sideB.annualSavingsPct ? ` (~${sideB.annualSavingsPct}% off)` : ''}` : `no published annual discount for ${sideB.displayName}`}.`
            : 'Compare current billing discounts directly on each vendor’s checkout page.'
        }`,
    },
    {
      question: isZh
        ? `${sideA.displayName} 与 ${sideB.displayName} 的真实可用额度和月费倍数哪个更高？`
        : `How do ${sideA.displayName} and ${sideB.displayName} compare on quota limits and measured API value?`,
      answer: isZh
        ? hasAnyBench
          ? `根据 aiplans.dev 独家 quota-bench 有条件实测（按公开 API 标价折算，非官方额度）：${
              sideA.quotaBench
                ? `${sideA.displayName} 实测月费倍数约 ${fmtMultiple(sideA.quotaBench.monthlyMultipleLow, sideA.quotaBench.monthlyMultipleHigh, sideA.quotaBench.monthlyMultipleMid)}（月约 $${Math.round(sideA.quotaBench.monthlyUsdLow).toLocaleString('en-US')}–$${Math.round(sideA.quotaBench.monthlyUsdHigh).toLocaleString('en-US')}，测试模型 ${sideA.quotaBench.measuredModel}）。`
                : `${sideA.displayName} 暂未纳入 quota-bench 实测。`
            }${
              sideB.quotaBench
                ? `${sideB.displayName} 实测月费倍数约 ${fmtMultiple(sideB.quotaBench.monthlyMultipleLow, sideB.quotaBench.monthlyMultipleHigh, sideB.quotaBench.monthlyMultipleMid)}（月约 $${Math.round(sideB.quotaBench.monthlyUsdLow).toLocaleString('en-US')}–$${Math.round(sideB.quotaBench.monthlyUsdHigh).toLocaleString('en-US')}，测试模型 ${sideB.quotaBench.measuredModel}）。`
                : `${sideB.displayName} 暂未纳入 quota-bench 实测。`
            } 实测结果受测试负载与时间窗限制，详见本站 quota-bench 报告。`
          : `两款套餐均暂未收录 quota-bench 实测月费倍数。按厂商公开口径：${sideA.displayName}（${sideA.economics.kind === 'rate' ? sideA.economics.basis : sideA.economics.kind === 'note' ? sideA.economics.text : sideA.economics.label}）；${sideB.displayName}（${sideB.economics.kind === 'rate' ? sideB.economics.basis : sideB.economics.kind === 'note' ? sideB.economics.text : sideB.economics.label}）。`
        : hasAnyBench
          ? `From aiplans.dev first-party quota-bench conditional measurements (valued at public API list prices, not official allowances): ${
              sideA.quotaBench
                ? `${sideA.displayName} measured ${fmtMultiple(sideA.quotaBench.monthlyMultipleLow, sideA.quotaBench.monthlyMultipleHigh, sideA.quotaBench.monthlyMultipleMid)} its monthly fee (~$${Math.round(sideA.quotaBench.monthlyUsdLow).toLocaleString('en-US')}–$${Math.round(sideA.quotaBench.monthlyUsdHigh).toLocaleString('en-US')}/mo on ${sideA.quotaBench.measuredModel}). `
                : `${sideA.displayName} has no quota-bench measurement yet. `
            }${
              sideB.quotaBench
                ? `${sideB.displayName} measured ${fmtMultiple(sideB.quotaBench.monthlyMultipleLow, sideB.quotaBench.monthlyMultipleHigh, sideB.quotaBench.monthlyMultipleMid)} its monthly fee (~$${Math.round(sideB.quotaBench.monthlyUsdLow).toLocaleString('en-US')}–$${Math.round(sideB.quotaBench.monthlyUsdHigh).toLocaleString('en-US')}/mo on ${sideB.quotaBench.measuredModel}).`
                : `${sideB.displayName} has no quota-bench measurement yet.`
            } See the quota-bench leaderboard for workload mix and caveats.`
          : `Neither plan has a quota-bench measurement yet. Published vendor quota status: ${sideA.displayName} (${sideA.economics.kind === 'rate' ? sideA.economics.basis : sideA.economics.kind === 'note' ? sideA.economics.text : sideA.economics.label}); ${sideB.displayName} (${sideB.economics.kind === 'rate' ? sideB.economics.basis : sideB.economics.kind === 'note' ? sideB.economics.text : sideB.economics.label}).`,
    },
    {
      question: isZh
        ? `${sideA.displayName} 和 ${sideB.displayName} 分别包含哪些主力模型？`
        : `Which flagship models are included in ${sideA.displayName} vs ${sideB.displayName}?`,
      answer: isZh
        ? `${sideA.displayName} 属于「${sideA.planKindLabel}」，当前已收录 ${sideA.includedModels.length} 款关联模型${
          sideA.includedModels.length > 0 ? `（如 ${sideA.includedModels.slice(0, 4).map((m) => m.name).join('、')}）` : ''
        }；${sideB.displayName} 属于「${sideB.planKindLabel}」，当前已收录 ${sideB.includedModels.length} 款关联模型${
          sideB.includedModels.length > 0 ? `（如 ${sideB.includedModels.slice(0, 4).map((m) => m.name).join('、')}）` : ''
        }。注意订阅套餐内的模型访问受应用端限额约束，不能直接抵扣独立 API Key 账单。`
        : `${sideA.displayName} (${sideA.planKindLabel}) currently maps to ${sideA.includedModels.length} tracked model(s)${
          sideA.includedModels.length > 0 ? ` (including ${sideA.includedModels.slice(0, 4).map((m) => m.name).join(', ')})` : ''
        }, while ${sideB.displayName} (${sideB.planKindLabel}) maps to ${sideB.includedModels.length} tracked model(s)${
          sideB.includedModels.length > 0 ? ` (including ${sideB.includedModels.slice(0, 4).map((m) => m.name).join(', ')})` : ''
        }. Subscription access applies inside the vendor’s app/CLI and does not generally replace metered API-key billing unless explicit API credits are stated.`,
    },
    {
      question: isZh
        ? `中国大陆用户可以直接订阅和支付 ${sideA.displayName} 或 ${sideB.displayName} 吗？`
        : `Can users in Mainland China subscribe to ${sideA.displayName} or ${sideB.displayName} directly?`,
      answer: isZh
        ? `${sideA.displayName}：${sideA.chinaAccess.label}——${sideA.chinaAccess.detail} ${sideB.displayName}：${sideB.chinaAccess.label}——${sideB.chinaAccess.detail}`
        : `${sideA.displayName}: ${sideA.chinaAccess.label} — ${sideA.chinaAccess.detail} ${sideB.displayName}: ${sideB.chinaAccess.label} — ${sideB.chinaAccess.detail}`,
    },
  ];

  return {
    canonicalPair: canonicalSubscriptionPairSlug(planA.slug, planB.slug),
    sideA,
    sideB,
    monthlyDiff: {
      cheaper: cheaperMonthly,
      diffUsd,
      savingsPct,
    },
    annualDiff: {
      cheaper: cheaperAnnual,
      diffUsd: annualDiffUsd,
    },
    quotaBenchComparison: {
      hasAny: hasAnyBench,
      hasBoth: hasBothBench,
      higherMultiple,
    },
    verdict: {
      headline,
      summary,
      priceWinnerLabel,
      quotaBenchLabel,
      modelsSummaryLabel,
      chinaAccessLabel,
    },
    faqs,
  };
}
