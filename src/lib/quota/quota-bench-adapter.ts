import type { LeaderRow } from '../quota-leaderboard';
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
  /**
   * Authoritative list of known active reset windows from data/quota/plan-windows.json.
   * Empty array when not independently disclosed/verified -> forces partial coverage.
   */
  knownActiveWindows: WindowKind[];
  /** Per-window measured API-list USD ranges (grouped by plan + model + scenarioId). */
  measuredWindowUsd: Partial<Record<WindowKind, { low: number; high: number }>>;
};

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

/** Resolves a canonical registry key from row.id or planName (e.g. claude-pro-output -> claude-pro). */
function resolveRegistryKey(
  baseIdSlug: string,
  planName: string,
  planWindowsRegistry: Readonly<Record<string, PlanWindowsEntry>>,
): string | null {
  const candidates = [baseIdSlug, slugify(planName)];
  for (const cand of candidates) {
    if (Object.hasOwn(planWindowsRegistry, cand)) return cand;
  }
  // Prefix match on dash boundary (e.g. google-ai-ultra-5x-neon -> google-ai-ultra-5x)
  const keys = Object.keys(planWindowsRegistry).sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (baseIdSlug.startsWith(`${key}-`) || slugify(planName) === key) return key;
  }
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
 * and shared-pools.json into calculator seed plans:
 * - Groups strictly by (plan, model, scenarioId) so distinct scenarios never overwrite each other.
 * - Merges multiple rows for the same (plan, model, scenarioId, window) by conservative
 *   envelope [min low, max high], making the output permutation-invariant.
 * - Never derives knownActiveWindows from measured rows; reads only from independent
 *   planWindowsRegistry so plans without verified window disclosures stay `partial`.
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
        ...(pool ? { sharedPoolId: pool.poolId, sharedPoolModels: [...pool.models] } : {}),
        knownActiveWindows: registryEntry ? [...registryEntry.activeWindows] : [],
        measuredWindowUsd: {},
      };
      byKey.set(key, entry);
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
