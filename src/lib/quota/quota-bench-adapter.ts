import type { LeaderRow } from '../quota-leaderboard';
import type { EvidenceQuality } from './calculator';
import type { WindowKind } from './engine';
import type { PlanWindowsEntry, SharedPoolEntry } from './ledger';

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
  /**
   * Authoritative list of known active reset windows from data/quota/plan-windows.json.
   * Empty array when not independently disclosed/verified -> forces partial coverage.
   */
  knownActiveWindows: WindowKind[];
  /** Per-window measured API-list USD ranges (grouped by plan + model + scenarioId). */
  measuredWindowUsd: Partial<Record<WindowKind, { low: number; high: number }>>;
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

/**
 * Pure adapter converting verified QUOTA_LEADER_ROWS + independent plan-windows.json
 * and shared-pools.json into calculator seed plans.
 * All rows from legacy QUOTA_LEADER_ROWS carry `evidenceQuality: 'legacy_single_account_conditional'`
 * so window completeness (`coverage: 'complete'`) stays strictly separated from deterministic
 * recommendation eligibility.
 */
export function buildCalculatorSeedPlans(
  rows: readonly LeaderRow[],
  planWindowsRegistry: Readonly<Record<string, PlanWindowsEntry>>,
  sharedPools: readonly SharedPoolEntry[] = [],
): CalculatorSeedPlan[] {
  const byKey = new Map<string, CalculatorSeedPlan>();
  const sortedRows = [...rows].sort((a, b) => a.id.localeCompare(b.id));

  for (const row of sortedRows) {
    if (!row.tierVerified || row.feeUsdMonthly === null) continue;
    if (row.derivedFromWeek) continue;

    const baseIdSlug = row.id.replace(/-(5h|week|month)(?:-|$)/, '-').replace(/-$/, '');
    const key = `${row.plan}::${row.model}::${row.mix}`;
    const wKey = toWindowKind(row.window);

    let entry = byKey.get(key);
    if (!entry) {
      const registryKey = resolveRegistryKey(baseIdSlug, row.plan, planWindowsRegistry);
      const registryEntry = registryKey ? planWindowsRegistry[registryKey] : undefined;
      const pool = findSharedPool(registryKey, row.model, sharedPools);
      entry = {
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
      byKey.set(key, entry);
    } else if (row.rough) {
      entry.hasRoughWindow = true;
    }

    const prev = entry.measuredWindowUsd[wKey];
    if (!prev) {
      entry.measuredWindowUsd[wKey] = { low: row.usd.low, high: row.usd.high };
    } else {
      entry.measuredWindowUsd[wKey] = {
        low: Math.min(prev.low, row.usd.low),
        high: Math.max(prev.high, row.usd.high),
      };
    }
  }

  return Array.from(byKey.values())
    .filter((p) => Object.keys(p.measuredWindowUsd).length > 0)
    .sort((a, b) =>
      a.planName.localeCompare(b.planName)
      || a.servedModel.localeCompare(b.servedModel)
      || a.scenarioId.localeCompare(b.scenarioId));
}
