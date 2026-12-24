import type { LeaderRow } from '../quota-leaderboard';
import type { EvidenceQuality } from './calculator';
import {
  aggregateBatchesV2,
  measuredBatchV2,
  type BatchEvaluationV2,
  type WindowKind,
} from './engine';
import type { LedgerBatchRecord, PlanWindowsEntry, SharedPoolEntry } from './ledger';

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
  windows: Partial<Record<WindowKind, VerifiedV2WindowSummary>>;
};

function batchConditionKey(batch: LedgerBatchRecord): string {
  const ctx = (batch.conditions.contextTier ?? 'default').trim().toLowerCase() || 'default';
  const peak = batch.conditions.peakStatus ?? 'unknown';
  return `${ctx}::${peak}`;
}

/**
 * Evaluates v2 ledger batches per (registryPlanSlug, normalizedServedModel, scenarioId, conditionKey, windowKind).
 * Pre-filters strictly before grouping:
 * - Rejects batches with `conditions.isolatedFromPool !== true` (shared-pool contamination).
 * - Rejects batches whose plan is missing from `planWindowsRegistry` or whose `measuredAt`
 *   precedes `planWindowsRegistry[planSlug].effectiveFrom`.
 * - Separates incompatible conditions (`contextTier`, `peakStatus`) so cross-tier batches never
 *   masquerade as repeated measurements and cross-window upgrades enforce consistent conditions.
 */
function buildVerifiedV2Index(
  batches: readonly LedgerBatchRecord[],
  planWindowsRegistry: Readonly<Record<string, PlanWindowsEntry>>,
): Map<string, VerifiedV2ConditionGroup[]> {
  const grouped = new Map<string, Map<string, Map<WindowKind, LedgerBatchRecord[]>>>();

  for (const batch of batches) {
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
    const condKey = batchConditionKey(batch);

    let byCond = grouped.get(baseKey);
    if (!byCond) {
      byCond = new Map<string, Map<WindowKind, LedgerBatchRecord[]>>();
      grouped.set(baseKey, byCond);
    }
    let byWin = byCond.get(condKey);
    if (!byWin) {
      byWin = new Map<WindowKind, LedgerBatchRecord[]>();
      byCond.set(condKey, byWin);
    }
    const list = byWin.get(batch.windowKind) ?? [];
    list.push(batch);
    byWin.set(batch.windowKind, list);
  }

  const verified = new Map<string, VerifiedV2ConditionGroup[]>();
  for (const [baseKey, byCond] of grouped.entries()) {
    const condGroups: VerifiedV2ConditionGroup[] = [];
    const sortedCondKeys = Array.from(byCond.keys()).sort();
    for (const conditionKey of sortedCondKeys) {
      const byWin = byCond.get(conditionKey)!;
      const winMap: Partial<Record<WindowKind, VerifiedV2WindowSummary>> = {};
      for (const [windowKind, records] of byWin.entries()) {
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
        condGroups.push({ conditionKey, windows: winMap });
      }
    }
    if (condGroups.length > 0) {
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

  // Upgrade matching plans ONLY when a single consistent condition group covers EVERY known active window.
  if (v2Batches.length > 0) {
    const v2Index = buildVerifiedV2Index(v2Batches, planWindowsRegistry);
    for (const { seed, registryKey } of byKey.values()) {
      if (!registryKey || seed.knownActiveWindows.length === 0) continue;
      const v2Key = `${slugify(registryKey)}::${slugify(seed.servedModel)}::${slugify(seed.scenarioId)}`;
      const conditionGroups = v2Index.get(v2Key);
      if (!conditionGroups) continue;

      // Require one consistent condition group (same contextTier + peakStatus) across all known windows.
      const qualifyingGroups = conditionGroups.filter((group) =>
        seed.knownActiveWindows.every((w) => group.windows[w] !== undefined),
      );
      if (qualifyingGroups.length === 0) continue;

      // Deterministically pick the qualifying group with the most qualified batches (tie-break by conditionKey).
      qualifyingGroups.sort((a, b) => {
        const countA = seed.knownActiveWindows.reduce((acc, w) => acc + a.windows[w]!.qualifiedBatchCount, 0);
        const countB = seed.knownActiveWindows.reduce((acc, w) => acc + b.windows[w]!.qualifiedBatchCount, 0);
        return (countB - countA) || a.conditionKey.localeCompare(b.conditionKey);
      });
      const chosen = qualifyingGroups[0];

      const upgradedUsd: Partial<Record<WindowKind, { low: number; high: number }>> = {};
      const upgradedNativeTokens: Partial<Record<WindowKind, { low: number; high: number }>> = {};
      let totalBatches = 0;
      for (const w of seed.knownActiveWindows) {
        const summary = chosen.windows[w]!;
        upgradedUsd[w] = summary.usdRange;
        upgradedNativeTokens[w] = summary.nativeTokensRange;
        totalBatches += summary.qualifiedBatchCount;
      }
      seed.measuredWindowUsd = upgradedUsd;
      seed.measuredWindowNativeTokens = upgradedNativeTokens;
      seed.evidenceQuality = 'v2_multi_batch_verified';
      seed.hasRoughWindow = false;
      seed.v2VerifiedBatchCount = totalBatches;
    }
  }

  return Array.from(byKey.values())
    .map((h) => h.seed)
    .filter((p) => Object.keys(p.measuredWindowUsd).length > 0)
    .sort((a, b) =>
      a.planName.localeCompare(b.planName)
      || a.servedModel.localeCompare(b.servedModel)
      || a.scenarioId.localeCompare(b.scenarioId));
}
