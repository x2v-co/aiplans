import type { LeaderRow } from '../quota-leaderboard';
import type { EvidenceQuality } from './calculator';
import {
  aggregateBatchesV2,
  isExactSameMix,
  measuredBatchV2,
  observedMixFromTokens,
  type BatchEvaluationV2,
  type UsageMixV2,
  type WindowKind,
} from './engine';
import type { LedgerBatchRecord, PlanWindowsEntry, SharedPoolEntry } from './ledger';

export type VerifiedV2Condition = {
  contextTier: string;
  peakStatus: 'peak' | 'off_peak' | 'unknown';
  observedMix: UsageMixV2;
  /** Human-readable condition label shown in selector when explicit conditions apply. */
  label: string;
};

export type CalculatorSeedPlan = {
  planSlug: string;
  planName: string;
  providerName: string;
  servedModel: string;
  scenarioId: string;
  monthlyFeeUsd: number;
  allowOverageApi: boolean;
  sharedPoolId?: string;
  sharedPoolModels?: string[];
  evidenceQuality: EvidenceQuality;
  hasRoughWindow: boolean;
  /** Number of qualified v2 independent batches backing this plan when upgraded. */
  v2VerifiedBatchCount?: number;
  /** Explicit measurement condition & exact observed token mix when backed by v2 verification. */
  verifiedCondition?: VerifiedV2Condition;
  /**
   * Authoritative list of known active reset windows from data/quota/plan-windows.json.
   * Empty array when not independently disclosed/verified -> forces partial coverage.
   */
  knownActiveWindows: WindowKind[];
  /** Per-window measured API-list USD ranges (grouped by plan + model + scenarioId). */
  measuredWindowUsd: Partial<Record<WindowKind, { low: number; high: number }>>;
  /** Per-window native observed-mix token capacity ranges when backed by v2 multi-batch verification. */
  measuredWindowNativeTokens?: Partial<Record<WindowKind, { low: number; high: number }>>;
};

/**
 * Explicit alias map from leaderboard row base IDs to canonical plan-windows.json keys.
 * Prefix matching is strictly forbidden so unregistered tiers (e.g. claude-pro-plus)
 * can NEVER inherit windows from claude-pro.
 */
const EXPLICIT_PLAN_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  'claude-pro-output': 'claude-pro',
  'claude-pro-agentic': 'claude-pro',
  'google-ai-ultra-5x-neon': 'google-ai-ultra-5x',
  'google-ai-ultra-5x-carbon': 'google-ai-ultra-5x',
  'volcengine-pro': 'volcengine-pro',
});

function toWindowKind(w: LeaderRow['window']): WindowKind {
  if (w === 'week') return 'weekly';
  if (w === 'month') return 'monthly';
  return '5h';
}

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function canonicalPlanSlug(plan: string, model: string, scenario: string): string {
  return `${slugify(plan)}::${slugify(model)}::${slugify(scenario)}`;
}

/** Exact registry lookup via explicit alias table only (zero prefix matching). */
function resolveRegistryKey(
  baseIdSlug: string,
  planName: string,
  planWindowsRegistry: Readonly<Record<string, PlanWindowsEntry>>,
): string | null {
  const aliased = EXPLICIT_PLAN_ALIASES[baseIdSlug];
  if (aliased && Object.hasOwn(planWindowsRegistry, aliased)) return aliased;
  if (Object.hasOwn(planWindowsRegistry, baseIdSlug)) return baseIdSlug;
  const planKey = slugify(planName);
  if (Object.hasOwn(planWindowsRegistry, planKey)) return planKey;
  return null;
}

function findSharedPool(
  registryKey: string | null,
  servedModel: string,
  sharedPools: readonly SharedPoolEntry[],
): SharedPoolEntry | undefined {
  if (!registryKey) return undefined;
  const modelNorm = servedModel.toLowerCase();
  return sharedPools.find(
    (pool) => pool.planSlug === registryKey
      && pool.models.some((m) => modelNorm.includes(m.toLowerCase())),
  );
}

const MIN_INDEPENDENT_V2_RUNS_PER_WINDOW = 2;

type VerifiedV2WindowSummary = {
  usdRange: { low: number; high: number };
  nativeTokensRange: { low: number; high: number };
  independentRunCount: number;
  qualifiedBatchCount: number;
};

type VerifiedV2ConditionGroup = {
  conditionKey: string;
  condition: VerifiedV2Condition;
  windows: Partial<Record<WindowKind, VerifiedV2WindowSummary>>;
};

function formatPctPrecision(v: number, decimals: number): string {
  const fixed = v.toFixed(decimals).replace(/\.?0+$/, '');
  return `${fixed || '0'}%`;
}

function formatMixSummary(mix: UsageMixV2, decimals = 2): string {
  const parts: string[] = [];
  if (mix.inputPct > 0) parts.push(`${formatPctPrecision(mix.inputPct, decimals)} in`);
  if (mix.cacheReadPct > 0) parts.push(`${formatPctPrecision(mix.cacheReadPct, decimals)} cr`);
  if (mix.cacheWritePct > 0) parts.push(`${formatPctPrecision(mix.cacheWritePct, decimals)} cw`);
  if (mix.outputPct > 0) parts.push(`${formatPctPrecision(mix.outputPct, decimals)} out`);
  return parts.join(' / ');
}

function formatConditionLabel(
  contextTierDisplay: string,
  peakStatus: 'peak' | 'off_peak' | 'unknown',
  observedMix: UsageMixV2,
  mixDecimals = 2,
): string {
  const parts: string[] = [];
  if (contextTierDisplay !== 'default') parts.push(contextTierDisplay);
  if (peakStatus !== 'unknown') parts.push(peakStatus);
  parts.push(formatMixSummary(observedMix, mixDecimals));
  return parts.join(' · ');
}

/** Uses 12 decimal places (stricter than isExactSameMix 1e-9 L1 tolerance) so distinct mix buckets never collapse. */
function canonicalMixKey(mix: UsageMixV2): string {
  return `${mix.inputPct.toFixed(12)}_${mix.cacheReadPct.toFixed(12)}_${mix.cacheWritePct.toFixed(12)}_${mix.outputPct.toFixed(12)}`;
}

/** Deterministic 64-bit hex digest (two 32-bit FNV-1a lanes) so distinct strings like ">128k" and "≤128k" never collide. */
function stableConditionHash(key: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < key.length; i++) {
    const c = key.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Evaluates v2 ledger batches per (registryPlanSlug, normalizedServedModel, scenarioId, contextTier, peakStatus, exactMix, windowKind).
 * Pre-filters strictly before grouping:
 * - Rejects batches with `conditions.isolatedFromPool !== true` (shared-pool contamination).
 * - Rejects batches whose plan is missing from `planWindowsRegistry` or whose `measuredAt`
 *   precedes `planWindowsRegistry[planSlug].effectiveFrom`.
 * - Separates incompatible conditions (`contextTier`, `peakStatus`) AND distinct four-category
 *   token mixes (via `isExactSameMix`, 1e-9 L1 tolerance) so cross-mix windows (e.g. 5h pure input
 *   vs weekly pure output) can NEVER be combined into a single native-exact-mix claim.
 */
function buildVerifiedV2Index(
  batches: readonly LedgerBatchRecord[],
  planWindowsRegistry: Readonly<Record<string, PlanWindowsEntry>>,
): Map<string, VerifiedV2ConditionGroup[]> {
  type Bucket = {
    contextTier: string;
    peakStatus: 'peak' | 'off_peak' | 'unknown';
    observedMix: UsageMixV2;
    byWin: Map<WindowKind, LedgerBatchRecord[]>;
  };

  // Sort deterministically by batchId before bucketing so bucket representatives are permutation-invariant.
  const sortedBatches = [...batches].sort((a, b) => a.batchId.localeCompare(b.batchId));
  const grouped = new Map<string, Bucket[]>();

  for (const batch of sortedBatches) {
    // 1. Must be isolated from shared pools to attribute capacity to a single model.
    if (batch.conditions.isolatedFromPool !== true) continue;

    // 2. Must match a registered plan window rule and be measured on/after its effectiveFrom date.
    const planKey = slugify(batch.planSlug);
    const registryEntry = Object.hasOwn(planWindowsRegistry, planKey)
      ? planWindowsRegistry[planKey]
      : undefined;
    if (!registryEntry) continue;
    const measuredMs = Date.parse(batch.measuredAt);
    const effectiveMs = Date.parse(registryEntry.effectiveFrom);
    if (!Number.isFinite(measuredMs) || !Number.isFinite(effectiveMs) || measuredMs < effectiveMs) {
      continue;
    }

    const baseKey = `${planKey}::${slugify(batch.servedModel)}::${slugify(batch.conditions.scenarioId)}`;
    const contextTier = (batch.conditions.contextTier ?? 'default').trim().toLowerCase() || 'default';
    const peakStatus = batch.conditions.peakStatus ?? 'unknown';
    const observedMix = observedMixFromTokens(batch.tokensConsumed);

    let buckets = grouped.get(baseKey);
    if (!buckets) {
      buckets = [];
      grouped.set(baseKey, buckets);
    }

    let bucket = buckets.find(
      (b) => b.contextTier === contextTier
        && b.peakStatus === peakStatus
        && isExactSameMix(b.observedMix, observedMix),
    );
    if (!bucket) {
      bucket = { contextTier, peakStatus, observedMix, byWin: new Map() };
      buckets.push(bucket);
    }
    const list = bucket.byWin.get(batch.windowKind) ?? [];
    list.push(batch);
    bucket.byWin.set(batch.windowKind, list);
  }

  const verified = new Map<string, VerifiedV2ConditionGroup[]>();
  for (const [baseKey, buckets] of grouped.entries()) {
    const condGroups: VerifiedV2ConditionGroup[] = [];
    for (const bucket of buckets) {
      const winMap: Partial<Record<WindowKind, VerifiedV2WindowSummary>> = {};
      for (const [windowKind, records] of bucket.byWin.entries()) {
        const evals: Array<{ record: LedgerBatchRecord; evaluation: BatchEvaluationV2 }> = records.map((record) => ({
          record,
          evaluation: measuredBatchV2(record),
        }));
        const agg = aggregateBatchesV2(evals.map((e) => e.evaluation));
        if (agg.status !== 'ok' || agg.intraScenarioVarianceWarning) continue;

        const qualified = evals.filter(
          (item): item is { record: LedgerBatchRecord; evaluation: Extract<BatchEvaluationV2, { status: 'finite' }> } =>
            item.evaluation.status === 'finite'
            && item.evaluation.precisionGrade !== 'coarse'
            && item.evaluation.windowValueUsd !== null,
        );
        const distinctRuns = new Set(qualified.map((q) => q.record.independentRunId));
        if (distinctRuns.size < MIN_INDEPENDENT_V2_RUNS_PER_WINDOW) continue;

        const low = Math.min(...qualified.map((q) => q.evaluation.windowValueUsd!.low));
        const high = Math.max(...qualified.map((q) => q.evaluation.windowValueUsd!.high));
        const tokLow = Math.min(...qualified.map((q) => q.evaluation.nativeWindowTokens.low));
        const tokHigh = Math.max(...qualified.map((q) => q.evaluation.nativeWindowTokens.high));
        winMap[windowKind] = {
          usdRange: { low, high },
          nativeTokensRange: { low: tokLow, high: tokHigh },
          independentRunCount: distinctRuns.size,
          qualifiedBatchCount: qualified.length,
        };
      }
      if (Object.keys(winMap).length > 0) {
        const conditionKey = `${bucket.contextTier}::${bucket.peakStatus}::${canonicalMixKey(bucket.observedMix)}`;
        condGroups.push({
          conditionKey,
          condition: {
            contextTier: bucket.contextTier,
            peakStatus: bucket.peakStatus,
            observedMix: bucket.observedMix,
            label: formatConditionLabel(bucket.contextTier, bucket.peakStatus, bucket.observedMix),
          },
          windows: winMap,
        });
      }
    }
    if (condGroups.length > 0) {
      condGroups.sort((a, b) => a.conditionKey.localeCompare(b.conditionKey));
      verified.set(baseKey, condGroups);
    }
  }
  return verified;
}

/**
 * Pure adapter converting verified QUOTA_LEADER_ROWS + independent plan-windows.json,
 * shared-pools.json, and optional v2 LedgerBatchRecord[] into calculator seed plans.
 * - Legacy QUOTA_LEADER_ROWS start with `evidenceQuality: 'legacy_single_account_conditional'`.
 * - A plan is automatically upgraded to `v2_multi_batch_verified` ONLY when EVERY known active
 *   window in plan-windows.json has >= 2 independent non-coarse finite v2 batches with complete
 *   USD valuation and no intra-scenario variance warning.
 */
export function buildCalculatorSeedPlans(
  rows: readonly LeaderRow[],
  planWindowsRegistry: Readonly<Record<string, PlanWindowsEntry>>,
  sharedPools: readonly SharedPoolEntry[] = [],
  v2Batches: readonly LedgerBatchRecord[] = [],
): CalculatorSeedPlan[] {
  const byKey = new Map<string, { seed: CalculatorSeedPlan; registryKey: string | null }>();
  const sortedRows = [...rows].sort((a, b) => a.id.localeCompare(b.id));

  for (const row of sortedRows) {
    if (!row.tierVerified || row.feeUsdMonthly === null) continue;
    if (row.derivedFromWeek) continue;

    const baseIdSlug = row.id.replace(/-(5h|week|month)(?:-|$)/, '-').replace(/-$/, '');
    const key = `${row.plan}::${row.model}::${row.mix}`;
    const wKey = toWindowKind(row.window);

    let holder = byKey.get(key);
    if (!holder) {
      const registryKey = resolveRegistryKey(baseIdSlug, row.plan, planWindowsRegistry);
      const registryEntry = registryKey ? planWindowsRegistry[registryKey] : undefined;
      const pool = findSharedPool(registryKey, row.model, sharedPools);
      const seed: CalculatorSeedPlan = {
        planSlug: canonicalPlanSlug(row.plan, row.model, row.mix),
        planName: row.plan,
        providerName: row.plan.split(' ')[0] ?? row.plan,
        servedModel: row.model,
        scenarioId: row.mix,
        monthlyFeeUsd: row.feeUsdMonthly,
        allowOverageApi: true,
        evidenceQuality: 'legacy_single_account_conditional',
        hasRoughWindow: row.rough,
        ...(pool ? { sharedPoolId: pool.poolId, sharedPoolModels: [...pool.models] } : {}),
        knownActiveWindows: registryEntry ? [...registryEntry.activeWindows] : [],
        measuredWindowUsd: {},
      };
      holder = { seed, registryKey };
      byKey.set(key, holder);
    } else if (row.rough) {
      holder.seed.hasRoughWindow = true;
    }

    const prev = holder.seed.measuredWindowUsd[wKey];
    if (!prev) {
      holder.seed.measuredWindowUsd[wKey] = { low: row.usd.low, high: row.usd.high };
    } else {
      holder.seed.measuredWindowUsd[wKey] = {
        low: Math.min(prev.low, row.usd.low),
        high: Math.max(prev.high, row.usd.high),
      };
    }
  }

  // Emit upgraded plans per qualifying (condition + exact mix) group.
  // Never silently pick one condition (e.g. off_peak) over another (e.g. peak) by sort order:
  // when multiple condition groups qualify, emit each explicitly labeled group so the user
  // sees and selects the exact condition.
  const v2Index = v2Batches.length > 0 ? buildVerifiedV2Index(v2Batches, planWindowsRegistry) : null;
  const outputPlans: CalculatorSeedPlan[] = [];

  for (const { seed, registryKey } of byKey.values()) {
    if (Object.keys(seed.measuredWindowUsd).length === 0) continue;

    if (!v2Index || !registryKey || seed.knownActiveWindows.length === 0) {
      outputPlans.push(seed);
      continue;
    }

    const v2Key = `${slugify(registryKey)}::${slugify(seed.servedModel)}::${slugify(seed.scenarioId)}`;
    const conditionGroups = v2Index.get(v2Key);
    const qualifyingGroups = conditionGroups
      ? conditionGroups.filter((group) => seed.knownActiveWindows.every((w) => group.windows[w] !== undefined))
      : [];

    if (qualifyingGroups.length === 0) {
      outputPlans.push(seed);
      continue;
    }

    const multipleGroups = qualifyingGroups.length > 1;
    // Choose the smallest decimal precision (2, 4, 6, 9, 12) that makes every qualifying group's label strictly unique.
    const precisionSteps = [2, 4, 6, 9, 12];
    let chosenDecimals = 2;
    if (multipleGroups) {
      for (const dec of precisionSteps) {
        const labels = new Set(
          qualifyingGroups.map((g) => formatConditionLabel(g.condition.contextTier, g.condition.peakStatus, g.condition.observedMix, dec)),
        );
        chosenDecimals = dec;
        if (labels.size === qualifyingGroups.length) break;
      }
    }

    const usedLabels = new Set<string>();
    const usedSlugs = new Set<string>();
    for (const group of qualifyingGroups) {
      const upgradedUsd: Partial<Record<WindowKind, { low: number; high: number }>> = {};
      const upgradedNativeTokens: Partial<Record<WindowKind, { low: number; high: number }>> = {};
      let totalBatches = 0;
      for (const w of seed.knownActiveWindows) {
        const summary = group.windows[w]!;
        upgradedUsd[w] = summary.usdRange;
        upgradedNativeTokens[w] = summary.nativeTokensRange;
        totalBatches += summary.qualifiedBatchCount;
      }
      const needsExplicitSlugSuffix =
        multipleGroups
        || group.condition.contextTier !== 'default'
        || group.condition.peakStatus !== 'unknown';

      const condHash = stableConditionHash(group.conditionKey);
      let label = formatConditionLabel(group.condition.contextTier, group.condition.peakStatus, group.condition.observedMix, chosenDecimals);
      if (usedLabels.has(label)) {
        label = `${label} [#${condHash.slice(0, 6)}]`;
      }
      usedLabels.add(label);

      let slug = needsExplicitSlugSuffix ? `${seed.planSlug}::cond-${condHash}` : seed.planSlug;
      let disambig = 2;
      while (usedSlugs.has(slug)) {
        slug = `${seed.planSlug}::cond-${condHash}-${disambig++}`;
      }
      usedSlugs.add(slug);

      outputPlans.push({
        ...seed,
        planSlug: slug,
        measuredWindowUsd: upgradedUsd,
        measuredWindowNativeTokens: upgradedNativeTokens,
        evidenceQuality: 'v2_multi_batch_verified',
        hasRoughWindow: false,
        v2VerifiedBatchCount: totalBatches,
        verifiedCondition: {
          ...group.condition,
          label,
        },
      });
    }
  }

  return outputPlans.sort((a, b) =>
    a.planName.localeCompare(b.planName)
    || a.servedModel.localeCompare(b.servedModel)
    || a.scenarioId.localeCompare(b.scenarioId)
    || a.planSlug.localeCompare(b.planSlug));
}
