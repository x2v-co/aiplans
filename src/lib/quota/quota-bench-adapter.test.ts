import assert from 'node:assert/strict';
import test from 'node:test';
import { QUOTA_LEADER_ROWS, type LeaderRow } from '../quota-leaderboard';
import { buildPlanCapacityInputFromSeed } from '../../components/quota-budget-calculator';
import { evaluateByBudget, evaluateByTargetUsage, type PaygChannelInput } from './calculator';
import { effectiveMonthlyCapV2, STANDARD_MIXES_V2, STANDARD_SCHEDULES } from './engine';
import { loadQuotaLedgerBundle, type LedgerBatchRecord } from './ledger';
import { buildCalculatorSeedPlans } from './quota-bench-adapter';

test('repository plan-windows.json marks fully measured plans complete, keeps unlisted plans partial, and attaches shared pools', () => {
  const bundle = loadQuotaLedgerBundle();
  const plans = buildCalculatorSeedPlans(QUOTA_LEADER_ROWS, bundle.planWindows, bundle.sharedPools);

  const byName = (name: string) => plans.filter((p) => p.planName === name);
  const coverageOf = (plan: (typeof plans)[number]) => {
    const measuredWindows = Object.entries(plan.measuredWindowUsd).map(([w, r]) => ({
      windowKind: w as '5h' | 'daily' | 'weekly' | 'monthly',
      tokensRange: { low: r!.low * 1e6, high: r!.high * 1e6 },
    }));
    return effectiveMonthlyCapV2({
      measuredWindows,
      knownActiveWindows: plan.knownActiveWindows,
      schedule: STANDARD_SCHEDULES.workday,
    }).coverage;
  };

  // Verified complete plans: Claude Pro, Volcengine Pro, Google AI Ultra (5x)
  for (const name of ['Claude Pro', 'Volcengine Coding Plan Pro', 'Google AI Ultra (5x)']) {
    const list = byName(name);
    assert.ok(list.length > 0, `expected ${name}`);
    for (const p of list) assert.equal(coverageOf(p), 'complete', `${p.planSlug} should be complete`);
  }

  // Unlisted / single-window plans MUST remain partial
  for (const name of ['ChatGPT Pro 200 (Codex)', 'X Subscription Ultra']) {
    const list = byName(name);
    assert.ok(list.length > 0, `expected ${name}`);
    for (const p of list) assert.equal(coverageOf(p), 'partial', `${p.planSlug} must remain partial`);
  }

  // Google AI Ultra (5x) Neon & Carbon MUST both carry sharedPoolId
  for (const p of byName('Google AI Ultra (5x)')) {
    assert.equal(p.sharedPoolId, 'google-ai-ultra-5x-gemini-pool');
  }

  // Codex PR #531 P1: legacy single-account plans MUST NOT be eligible for deterministic "guaranteed" claims
  for (const p of plans) {
    assert.equal(p.evidenceQuality, 'legacy_single_account_conditional');
  }
});

test('Codex PR #531 P2: unregistered claude-pro-plus MUST NOT inherit claude-pro windows via prefix match', () => {
  const bundle = loadQuotaLedgerBundle();
  const fakePlus: LeaderRow = {
    id: 'claude-pro-plus-week',
    plan: 'Claude Pro Plus',
    model: 'claude-opus-5-5',
    window: 'week',
    mix: 'agentic',
    feeUsdMonthly: 40,
    usd: { low: 400, mid: 450, high: 500 },
    rough: false,
    tierVerified: true,
    date: '2026-12-24',
    confidence: 'low',
    anchor: '/test',
  };
  const built = buildCalculatorSeedPlans([fakePlus], bundle.planWindows, bundle.sharedPools);
  assert.equal(built.length, 1);
  assert.deepEqual(built[0].knownActiveWindows, []);
});

test('Codex PR #529 P1-1: empty plan-windows.json forces all plans to partial coverage (never complete)', () => {
  const plans = buildCalculatorSeedPlans(QUOTA_LEADER_ROWS, {});
  assert.ok(plans.length > 0);
  for (const plan of plans) {
    assert.deepEqual(plan.knownActiveWindows, []);
    const measuredWindows = Object.entries(plan.measuredWindowUsd).map(([w, r]) => ({
      windowKind: w as '5h' | 'daily' | 'weekly' | 'monthly',
      tokensRange: { low: r!.low * 1e6, high: r!.high * 1e6 },
    }));
    const cap = effectiveMonthlyCapV2({
      measuredWindows,
      knownActiveWindows: plan.knownActiveWindows,
      schedule: STANDARD_SCHEDULES.workday,
    });
    assert.equal(cap.coverage, 'partial', `${plan.planSlug} must stay partial without verified plan-windows.json`);
    assert.equal(cap.effectiveTokens.low, null);
  }
});

test('Codex PR #529 P1-3: Claude Pro output and agentic scenarios stay separate and order-invariant', () => {
  const forward = buildCalculatorSeedPlans(QUOTA_LEADER_ROWS, {});
  const reversed = buildCalculatorSeedPlans([...QUOTA_LEADER_ROWS].reverse(), {});
  assert.deepEqual(forward, reversed);

  const claudePlans = forward.filter((p) => p.planName === 'Claude Pro');
  const scenarios = new Set(claudePlans.map((p) => p.scenarioId));
  assert.ok(scenarios.has('output'), 'expected separate Claude Pro output scenario');
  assert.ok(scenarios.has('agentic'), 'expected separate Claude Pro agentic scenario');

  const outPlan = claudePlans.find((p) => p.scenarioId === 'output')!;
  const agPlan = claudePlans.find((p) => p.scenarioId === 'agentic')!;
  assert.notEqual(outPlan.measuredWindowUsd.weekly?.high, agPlan.measuredWindowUsd.weekly?.high);
});

test('same (plan, model, scenarioId, window) rows merge conservatively without order dependence', () => {
  const rowA: LeaderRow = {
    id: 'test-plan-week-a',
    plan: 'Test Plan',
    model: 'model-1',
    window: 'week',
    mix: 'agentic',
    feeUsdMonthly: 20,
    usd: { low: 100, mid: 110, high: 120 },
    rough: false,
    tierVerified: true,
    date: '2026-12-24',
    confidence: 'low',
    anchor: '/test',
  };
  const rowB: LeaderRow = {
    ...rowA,
    id: 'test-plan-week-b',
    usd: { low: 90, mid: 130, high: 150 },
  };
  const fwd = buildCalculatorSeedPlans([rowA, rowB], {});
  const rev = buildCalculatorSeedPlans([rowB, rowA], {});
  assert.deepEqual(fwd, rev);
  assert.deepEqual(fwd[0].measuredWindowUsd.weekly, { low: 90, high: 150 });
});

function makeV2Batch(overrides: Partial<LedgerBatchRecord> & {
  batchId: string;
  windowKind: '5h' | 'daily' | 'weekly' | 'monthly';
  independentRunId: string;
  afterPct?: number;
  inputTokens?: number;
}): LedgerBatchRecord {
  const after = overrides.afterPct ?? 50;
  const inputTokens = overrides.inputTokens ?? 20_000_000;
  return {
    schemaVersion: 2,
    batchId: overrides.batchId,
    planSlug: overrides.planSlug ?? 'claude-pro',
    servedModel: overrides.servedModel ?? 'Claude Opus 5.5',
    windowKind: overrides.windowKind,
    scenarioId: overrides.scenarioId ?? 'agentic',
    measuredAt: overrides.measuredAt ?? '2026-12-24T12:00:00Z',
    independentRunId: overrides.independentRunId,
    meter: overrides.meter ?? {
      before: 0,
      after,
      step: 1,
      quantization: 'round',
      beforeIsExactZero: true,
    },
    censoring: overrides.censoring ?? {
      capStatus: 'confirmed_not_capped',
      ledgerComplete: true,
    },
    tokensConsumed: overrides.tokensConsumed ?? {
      input: inputTokens,
      cacheRead: 0,
      cacheWrite: 0,
      output: 0,
    },
    officialPriceSnapshot: overrides.officialPriceSnapshot ?? {
      input: 5, // $5/MTok => 20M = $100 consumed
      cacheRead: 0.5,
      cacheWrite: 6.25,
      cacheWriteBasis: '5m_ttl',
      output: 25,
      verifiedAt: '2026-12-24',
      sourceUrl: 'https://anthropic.com/pricing',
    },
    conditions: overrides.conditions ?? {
      scenarioId: overrides.scenarioId ?? 'agentic',
      isolatedFromPool: true,
    },
    evidenceUrls: ['https://example.com/evidence'],
  };
}

test('PR A4: upgrades plan to v2_multi_batch_verified ONLY when every known active window has >=2 independent non-coarse finite v2 batches', () => {
  const bundle = loadQuotaLedgerBundle();
  const targetModel = QUOTA_LEADER_ROWS.find((r) => r.plan === 'Claude Pro' && r.mix === 'agentic')!.model;

  // 2 independent 5h batches + 2 independent weekly batches (Claude Pro knownActiveWindows = ['5h', 'weekly'])
  const fullV2Batches: LedgerBatchRecord[] = [
    makeV2Batch({ batchId: 'b-5h-1', windowKind: '5h', independentRunId: 'run-5h-1', servedModel: targetModel, afterPct: 50, inputTokens: 10_000_000 }),
    makeV2Batch({ batchId: 'b-5h-2', windowKind: '5h', independentRunId: 'run-5h-2', servedModel: targetModel, afterPct: 50, inputTokens: 10_000_000 }),
    makeV2Batch({ batchId: 'b-wk-1', windowKind: 'weekly', independentRunId: 'run-wk-1', servedModel: targetModel, afterPct: 50, inputTokens: 40_000_000 }),
    makeV2Batch({ batchId: 'b-wk-2', windowKind: 'weekly', independentRunId: 'run-wk-2', servedModel: targetModel, afterPct: 50, inputTokens: 40_000_000 }),
  ];

  const upgraded = buildCalculatorSeedPlans(QUOTA_LEADER_ROWS, bundle.planWindows, bundle.sharedPools, fullV2Batches);
  const upgradedRev = buildCalculatorSeedPlans(QUOTA_LEADER_ROWS, bundle.planWindows, bundle.sharedPools, [...fullV2Batches].reverse());
  assert.deepEqual(upgraded, upgradedRev);

  const claudeAgentic = upgraded.find((p) => p.planName === 'Claude Pro' && p.scenarioId === 'agentic')!;
  const claudeOutput = upgraded.find((p) => p.planName === 'Claude Pro' && p.scenarioId === 'output')!;
  assert.equal(claudeAgentic.evidenceQuality, 'v2_multi_batch_verified');
  assert.equal(claudeAgentic.hasRoughWindow, false);
  assert.equal(claudeAgentic.v2VerifiedBatchCount, 4);
  // 10M * $5/M = $50 at 50% (+/-0.5%) -> ~$99.01..$101.01 for 5h
  assert.ok(claudeAgentic.measuredWindowUsd['5h']!.low > 98 && claudeAgentic.measuredWindowUsd['5h']!.high < 102);
  // Unrelated scenario (output) MUST stay legacy conditional
  assert.equal(claudeOutput.evidenceQuality, 'legacy_single_account_conditional');

  // Guard 1: missing weekly window -> stays legacy conditional
  const only5h = buildCalculatorSeedPlans(QUOTA_LEADER_ROWS, bundle.planWindows, bundle.sharedPools, fullV2Batches.slice(0, 2));
  assert.equal(only5h.find((p) => p.planName === 'Claude Pro' && p.scenarioId === 'agentic')!.evidenceQuality, 'legacy_single_account_conditional');

  // Guard 2: duplicate independentRunId on weekly (only 1 distinct run) -> stays legacy conditional
  const dupRun = [
    fullV2Batches[0],
    fullV2Batches[1],
    fullV2Batches[2],
    { ...fullV2Batches[3], independentRunId: 'run-wk-1' },
  ];
  const withDup = buildCalculatorSeedPlans(QUOTA_LEADER_ROWS, bundle.planWindows, bundle.sharedPools, dupRun);
  assert.equal(withDup.find((p) => p.planName === 'Claude Pro' && p.scenarioId === 'agentic')!.evidenceQuality, 'legacy_single_account_conditional');

  // Guard 3: censored or coarse batch on weekly -> stays legacy conditional
  const withCensored = [
    fullV2Batches[0],
    fullV2Batches[1],
    fullV2Batches[2],
    makeV2Batch({
      batchId: 'b-wk-censored',
      windowKind: 'weekly',
      independentRunId: 'run-wk-c',
      servedModel: targetModel,
      afterPct: 100,
      censoring: { capStatus: 'unknown_at_cap', ledgerComplete: true },
    }),
  ];
  const resCensored = buildCalculatorSeedPlans(QUOTA_LEADER_ROWS, bundle.planWindows, bundle.sharedPools, withCensored);
  assert.equal(resCensored.find((p) => p.planName === 'Claude Pro' && p.scenarioId === 'agentic')!.evidenceQuality, 'legacy_single_account_conditional');

  // Guard 4: intra-scenario variance warning (disjoint high-precision batches on same window) -> stays legacy conditional
  const disjointBatches = [
    fullV2Batches[0],
    fullV2Batches[1],
    fullV2Batches[2],
    makeV2Batch({ batchId: 'b-wk-disjoint', windowKind: 'weekly', independentRunId: 'run-wk-d', servedModel: targetModel, afterPct: 50, inputTokens: 80_000_000 }),
  ];
  const resDisjoint = buildCalculatorSeedPlans(QUOTA_LEADER_ROWS, bundle.planWindows, bundle.sharedPools, disjointBatches);
  assert.equal(resDisjoint.find((p) => p.planName === 'Claude Pro' && p.scenarioId === 'agentic')!.evidenceQuality, 'legacy_single_account_conditional');
});

test('Codex PR #534 P1-1: manual Q (both Q=5 and Q=1) MUST stay conditional and never flip beatsPaygGuaranteed or deterministic recommendation', () => {
  const bundle = loadQuotaLedgerBundle();
  const targetModel = QUOTA_LEADER_ROWS.find((r) => r.plan === 'Claude Pro' && r.mix === 'agentic')!.model;
  const fullV2Batches: LedgerBatchRecord[] = [
    makeV2Batch({ batchId: 'b-5h-1', windowKind: '5h', independentRunId: 'run-5h-1', servedModel: targetModel, afterPct: 50, inputTokens: 10_000_000 }),
    makeV2Batch({ batchId: 'b-5h-2', windowKind: '5h', independentRunId: 'run-5h-2', servedModel: targetModel, afterPct: 50, inputTokens: 10_000_000 }),
    makeV2Batch({ batchId: 'b-wk-1', windowKind: 'weekly', independentRunId: 'run-wk-1', servedModel: targetModel, afterPct: 50, inputTokens: 40_000_000 }),
    makeV2Batch({ batchId: 'b-wk-2', windowKind: 'weekly', independentRunId: 'run-wk-2', servedModel: targetModel, afterPct: 50, inputTokens: 40_000_000 }),
  ];
  const upgraded = buildCalculatorSeedPlans(QUOTA_LEADER_ROWS, bundle.planWindows, bundle.sharedPools, fullV2Batches);
  const claudeAgentic = upgraded.find((p) => p.planName === 'Claude Pro' && p.scenarioId === 'agentic')!;
  assert.equal(claudeAgentic.evidenceQuality, 'v2_multi_batch_verified');

  const cheapPayg: PaygChannelInput = {
    providerSlug: 'cheap-api',
    providerName: 'Cheap API',
    modelSlug: targetModel,
    prices: { input: 0.02, cacheRead: 0.02, cacheWrite: 0.02, cacheWriteBasis: 'official_equals_input', output: 0.02 },
    verifiedAt: '2026-12-24',
    sourceUrl: 'https://example.com',
  };

  for (const manualQ of [5, 1]) {
    const planInput = buildPlanCapacityInputFromSeed(claudeAgentic, manualQ, STANDARD_SCHEDULES.workday);
    assert.equal(planInput.projectionBasis, 'manual_q_conditional');

    const budget = evaluateByBudget({
      monthlyBudgetUsd: 100,
      spendRemainderOnApi: true,
      plans: [planInput],
      channels: [cheapPayg],
      mix: STANDARD_MIXES_V2.coding_high_cache_no_write,
    });
    assert.equal(budget.withinBudgetCompletePlans[0].beatsPaygGuaranteed, false, `manual Q=${manualQ} must never claim guaranteed savings`);

    const usage = evaluateByTargetUsage({
      targetMonthlyTokens: 200e6,
      plans: [planInput],
      channels: [cheapPayg],
      mix: STANDARD_MIXES_V2.coding_high_cache_no_write,
    });
    assert.equal(usage.recommendedPlans.length, 0, `manual Q=${manualQ} must not enter deterministic recommendations`);
    assert.equal(usage.unverifiedOrExcludedPlans[0].eligibleForDeterministicRecommendation, false);
  }

  // Omitting manual Q uses v2 native observed-mix tokens directly (`native_exact_mix`)
  const nativeInput = buildPlanCapacityInputFromSeed(claudeAgentic, null, STANDARD_SCHEDULES.workday);
  assert.equal(nativeInput.projectionBasis, 'native_exact_mix');
  assert.ok(nativeInput.effectiveCap.effectiveTokens.low !== null && nativeInput.effectiveCap.effectiveTokens.low > 300e6);
});

test('Codex PR #534 P1-2: rejects unisolated shared-pool batches, pre-effectiveFrom batches, and mixed contextTier batches', () => {
  const bundle = loadQuotaLedgerBundle();
  const neonRow = QUOTA_LEADER_ROWS.find((r) => r.plan === 'Google AI Ultra (5x)' && r.model.toLowerCase().includes('neon'))!;
  const claudeModel = QUOTA_LEADER_ROWS.find((r) => r.plan === 'Claude Pro' && r.mix === 'agentic')!.model;

  // Case 1: Google AI Ultra (5x) Neon with isolatedFromPool=false -> MUST NOT upgrade
  const unisolatedNeon: LedgerBatchRecord[] = [
    makeV2Batch({
      batchId: 'neon-1', planSlug: 'google-ai-ultra-5x', servedModel: neonRow.model, scenarioId: neonRow.mix,
      windowKind: 'weekly', independentRunId: 'n-1',
      conditions: { scenarioId: neonRow.mix, isolatedFromPool: false },
    }),
    makeV2Batch({
      batchId: 'neon-2', planSlug: 'google-ai-ultra-5x', servedModel: neonRow.model, scenarioId: neonRow.mix,
      windowKind: 'weekly', independentRunId: 'n-2',
      conditions: { scenarioId: neonRow.mix, isolatedFromPool: false },
    }),
  ];
  const resUnisolated = buildCalculatorSeedPlans(QUOTA_LEADER_ROWS, bundle.planWindows, bundle.sharedPools, unisolatedNeon);
  const neonPlan1 = resUnisolated.find((p) => p.planName === 'Google AI Ultra (5x)' && p.servedModel === neonRow.model)!;
  assert.equal(neonPlan1.evidenceQuality, 'legacy_single_account_conditional');

  // Case 2: Isolated, but measuredAt (2026-01-01) precedes plan-windows effectiveFrom (2026-12-18) -> MUST NOT upgrade
  const staleNeon: LedgerBatchRecord[] = [
    makeV2Batch({
      batchId: 'neon-old-1', planSlug: 'google-ai-ultra-5x', servedModel: neonRow.model, scenarioId: neonRow.mix,
      windowKind: 'weekly', independentRunId: 'n-old-1', measuredAt: '2026-01-01T00:00:00Z',
      conditions: { scenarioId: neonRow.mix, isolatedFromPool: true },
    }),
    makeV2Batch({
      batchId: 'neon-old-2', planSlug: 'google-ai-ultra-5x', servedModel: neonRow.model, scenarioId: neonRow.mix,
      windowKind: 'weekly', independentRunId: 'n-old-2', measuredAt: '2026-01-02T00:00:00Z',
      conditions: { scenarioId: neonRow.mix, isolatedFromPool: true },
    }),
  ];
  const resStale = buildCalculatorSeedPlans(QUOTA_LEADER_ROWS, bundle.planWindows, bundle.sharedPools, staleNeon);
  const neonPlan2 = resStale.find((p) => p.planName === 'Google AI Ultra (5x)' && p.servedModel === neonRow.model)!;
  assert.equal(neonPlan2.evidenceQuality, 'legacy_single_account_conditional');

  // Case 3: Mixed contextTiers (1 short + 1 long per window -> neither tier has 2 runs) -> MUST NOT upgrade
  const mixedCtx: LedgerBatchRecord[] = [
    makeV2Batch({ batchId: 'c-5h-s', windowKind: '5h', independentRunId: 'r-1', servedModel: claudeModel, conditions: { scenarioId: 'agentic', contextTier: 'short', isolatedFromPool: true } }),
    makeV2Batch({ batchId: 'c-5h-l', windowKind: '5h', independentRunId: 'r-2', servedModel: claudeModel, conditions: { scenarioId: 'agentic', contextTier: 'long', isolatedFromPool: true } }),
    makeV2Batch({ batchId: 'c-wk-s', windowKind: 'weekly', independentRunId: 'r-3', servedModel: claudeModel, conditions: { scenarioId: 'agentic', contextTier: 'short', isolatedFromPool: true } }),
    makeV2Batch({ batchId: 'c-wk-l', windowKind: 'weekly', independentRunId: 'r-4', servedModel: claudeModel, conditions: { scenarioId: 'agentic', contextTier: 'long', isolatedFromPool: true } }),
  ];
  const resMixedCtx = buildCalculatorSeedPlans(QUOTA_LEADER_ROWS, bundle.planWindows, bundle.sharedPools, mixedCtx);
  assert.equal(resMixedCtx.find((p) => p.planName === 'Claude Pro' && p.scenarioId === 'agentic')!.evidenceQuality, 'legacy_single_account_conditional');

  // Case 4: Cross-window condition mismatch (5h has 2 short runs, weekly has 2 long runs) -> MUST NOT upgrade
  const crossWinMismatch: LedgerBatchRecord[] = [
    makeV2Batch({ batchId: 'm-5h-1', windowKind: '5h', independentRunId: 'x-1', servedModel: claudeModel, conditions: { scenarioId: 'agentic', contextTier: 'short', isolatedFromPool: true } }),
    makeV2Batch({ batchId: 'm-5h-2', windowKind: '5h', independentRunId: 'x-2', servedModel: claudeModel, conditions: { scenarioId: 'agentic', contextTier: 'short', isolatedFromPool: true } }),
    makeV2Batch({ batchId: 'm-wk-1', windowKind: 'weekly', independentRunId: 'x-3', servedModel: claudeModel, conditions: { scenarioId: 'agentic', contextTier: 'long', isolatedFromPool: true } }),
    makeV2Batch({ batchId: 'm-wk-2', windowKind: 'weekly', independentRunId: 'x-4', servedModel: claudeModel, conditions: { scenarioId: 'agentic', contextTier: 'long', isolatedFromPool: true } }),
  ];
  const resCrossWin = buildCalculatorSeedPlans(QUOTA_LEADER_ROWS, bundle.planWindows, bundle.sharedPools, crossWinMismatch);
  assert.equal(resCrossWin.find((p) => p.planName === 'Claude Pro' && p.scenarioId === 'agentic')!.evidenceQuality, 'legacy_single_account_conditional');
});

test('Codex PR #534 R2 P1-1: cross-mix windows (5h pure input vs weekly pure output) MUST NOT upgrade to native_exact_mix', () => {
  const bundle = loadQuotaLedgerBundle();
  const claudeModel = QUOTA_LEADER_ROWS.find((r) => r.plan === 'Claude Pro' && r.mix === 'agentic')!.model;

  const crossMixBatches: LedgerBatchRecord[] = [
    makeV2Batch({
      batchId: 'cm-5h-1', windowKind: '5h', independentRunId: 'cm-1', servedModel: claudeModel,
      tokensConsumed: { input: 10_000_000, cacheRead: 0, cacheWrite: 0, output: 0 },
    }),
    makeV2Batch({
      batchId: 'cm-5h-2', windowKind: '5h', independentRunId: 'cm-2', servedModel: claudeModel,
      tokensConsumed: { input: 10_000_000, cacheRead: 0, cacheWrite: 0, output: 0 },
    }),
    makeV2Batch({
      batchId: 'cm-wk-1', windowKind: 'weekly', independentRunId: 'cm-3', servedModel: claudeModel,
      tokensConsumed: { input: 0, cacheRead: 0, cacheWrite: 0, output: 40_000_000 },
    }),
    makeV2Batch({
      batchId: 'cm-wk-2', windowKind: 'weekly', independentRunId: 'cm-4', servedModel: claudeModel,
      tokensConsumed: { input: 0, cacheRead: 0, cacheWrite: 0, output: 40_000_000 },
    }),
  ];

  const built = buildCalculatorSeedPlans(QUOTA_LEADER_ROWS, bundle.planWindows, bundle.sharedPools, crossMixBatches);
  const claudeAgentic = built.find((p) => p.planName === 'Claude Pro' && p.scenarioId === 'agentic')!;
  assert.equal(claudeAgentic.evidenceQuality, 'legacy_single_account_conditional');
  assert.equal(claudeAgentic.measuredWindowNativeTokens, undefined);

  const planInput = buildPlanCapacityInputFromSeed(claudeAgentic, null, STANDARD_SCHEDULES.workday);
  const budget = evaluateByBudget({
    monthlyBudgetUsd: 100,
    spendRemainderOnApi: true,
    plans: [planInput],
    channels: [{
      providerSlug: 'api-10c',
      providerName: 'API 10c',
      modelSlug: claudeModel,
      prices: { input: 0.1, cacheRead: 0.1, cacheWrite: 0.1, cacheWriteBasis: 'official_equals_input', output: 0.1 },
      verifiedAt: '2026-12-24',
      sourceUrl: 'https://example.com',
    }],
    mix: STANDARD_MIXES_V2.coding_high_cache_no_write,
  });
  assert.equal(budget.withinBudgetCompletePlans.length, 0);
});

test('Codex PR #534 R2 P1-2: simultaneous peak and off_peak qualifying groups emit BOTH explicitly labeled plans with distinct verdicts', () => {
  const bundle = loadQuotaLedgerBundle();
  const claudeModel = QUOTA_LEADER_ROWS.find((r) => r.plan === 'Claude Pro' && r.mix === 'agentic')!.model;

  // Peak group: 1M / 5h (50%), 4M / weekly (50%) -> monthly lower ~34.4M (cannot guarantee beating $0.10/M API)
  // Off-peak group: 10M / 5h (50%), 40M / weekly (50%) -> monthly lower ~344.4M (beats $0.10/M API)
  const dualPeakBatches: LedgerBatchRecord[] = [
    makeV2Batch({ batchId: 'pk-5h-1', windowKind: '5h', independentRunId: 'pk-1', servedModel: claudeModel, inputTokens: 1_000_000, conditions: { scenarioId: 'agentic', peakStatus: 'peak', isolatedFromPool: true } }),
    makeV2Batch({ batchId: 'pk-5h-2', windowKind: '5h', independentRunId: 'pk-2', servedModel: claudeModel, inputTokens: 1_000_000, conditions: { scenarioId: 'agentic', peakStatus: 'peak', isolatedFromPool: true } }),
    makeV2Batch({ batchId: 'pk-wk-1', windowKind: 'weekly', independentRunId: 'pk-3', servedModel: claudeModel, inputTokens: 4_000_000, conditions: { scenarioId: 'agentic', peakStatus: 'peak', isolatedFromPool: true } }),
    makeV2Batch({ batchId: 'pk-wk-2', windowKind: 'weekly', independentRunId: 'pk-4', servedModel: claudeModel, inputTokens: 4_000_000, conditions: { scenarioId: 'agentic', peakStatus: 'peak', isolatedFromPool: true } }),
    makeV2Batch({ batchId: 'op-5h-1', windowKind: '5h', independentRunId: 'op-1', servedModel: claudeModel, inputTokens: 10_000_000, conditions: { scenarioId: 'agentic', peakStatus: 'off_peak', isolatedFromPool: true } }),
    makeV2Batch({ batchId: 'op-5h-2', windowKind: '5h', independentRunId: 'op-2', servedModel: claudeModel, inputTokens: 10_000_000, conditions: { scenarioId: 'agentic', peakStatus: 'off_peak', isolatedFromPool: true } }),
    makeV2Batch({ batchId: 'op-wk-1', windowKind: 'weekly', independentRunId: 'op-3', servedModel: claudeModel, inputTokens: 40_000_000, conditions: { scenarioId: 'agentic', peakStatus: 'off_peak', isolatedFromPool: true } }),
    makeV2Batch({ batchId: 'op-wk-2', windowKind: 'weekly', independentRunId: 'op-4', servedModel: claudeModel, inputTokens: 40_000_000, conditions: { scenarioId: 'agentic', peakStatus: 'off_peak', isolatedFromPool: true } }),
  ];

  const built = buildCalculatorSeedPlans(QUOTA_LEADER_ROWS, bundle.planWindows, bundle.sharedPools, dualPeakBatches);
  const agenticPlans = built.filter((p) => p.planName === 'Claude Pro' && p.scenarioId === 'agentic');
  assert.equal(agenticPlans.length, 2, 'must emit both peak and off_peak explicitly rather than hiding one');

  const peakPlan = agenticPlans.find((p) => p.verifiedCondition?.peakStatus === 'peak')!;
  const offPeakPlan = agenticPlans.find((p) => p.verifiedCondition?.peakStatus === 'off_peak')!;
  assert.ok(peakPlan && offPeakPlan);
  assert.equal(peakPlan.verifiedCondition?.label, 'peak · 100% in');
  assert.equal(offPeakPlan.verifiedCondition?.label, 'off_peak · 100% in');

  const api10c: PaygChannelInput = {
    providerSlug: 'api-10c',
    providerName: 'API 10c',
    modelSlug: claudeModel,
    prices: { input: 0.1, cacheRead: 0.1, cacheWrite: 0.1, cacheWriteBasis: 'official_equals_input', output: 0.1 },
    verifiedAt: '2026-12-24',
    sourceUrl: 'https://example.com',
  };

  const peakBudget = evaluateByBudget({
    monthlyBudgetUsd: 100,
    spendRemainderOnApi: true,
    plans: [buildPlanCapacityInputFromSeed(peakPlan, null, STANDARD_SCHEDULES.workday)],
    channels: [api10c],
    mix: STANDARD_MIXES_V2.coding_high_cache_no_write,
  });
  const offPeakBudget = evaluateByBudget({
    monthlyBudgetUsd: 100,
    spendRemainderOnApi: true,
    plans: [buildPlanCapacityInputFromSeed(offPeakPlan, null, STANDARD_SCHEDULES.workday)],
    channels: [api10c],
    mix: STANDARD_MIXES_V2.coding_high_cache_no_write,
  });

  assert.equal(peakBudget.withinBudgetCompletePlans[0].beatsPaygGuaranteed, false);
  assert.equal(offPeakBudget.withinBudgetCompletePlans[0].beatsPaygGuaranteed, true);
});

test('Codex PR #534 R3 P1: ">128k" vs "≤128k" context tiers produce distinct planSlugs; pure-input vs pure-output produce distinct labels', () => {
  const bundle = loadQuotaLedgerBundle();
  const claudeModel = QUOTA_LEADER_ROWS.find((r) => r.plan === 'Claude Pro' && r.mix === 'agentic')!.model;

  // Case 1: ">128k" vs "≤128k" (both would collapse to "128k" under lossy slugify)
  const ctxBatches: LedgerBatchRecord[] = [
    makeV2Batch({ batchId: 'gt-5h-1', windowKind: '5h', independentRunId: 'g1', servedModel: claudeModel, inputTokens: 1_000_000, conditions: { scenarioId: 'agentic', contextTier: '>128k', isolatedFromPool: true } }),
    makeV2Batch({ batchId: 'gt-5h-2', windowKind: '5h', independentRunId: 'g2', servedModel: claudeModel, inputTokens: 1_000_000, conditions: { scenarioId: 'agentic', contextTier: '>128k', isolatedFromPool: true } }),
    makeV2Batch({ batchId: 'gt-wk-1', windowKind: 'weekly', independentRunId: 'g3', servedModel: claudeModel, inputTokens: 4_000_000, conditions: { scenarioId: 'agentic', contextTier: '>128k', isolatedFromPool: true } }),
    makeV2Batch({ batchId: 'gt-wk-2', windowKind: 'weekly', independentRunId: 'g4', servedModel: claudeModel, inputTokens: 4_000_000, conditions: { scenarioId: 'agentic', contextTier: '>128k', isolatedFromPool: true } }),
    makeV2Batch({ batchId: 'le-5h-1', windowKind: '5h', independentRunId: 'l1', servedModel: claudeModel, inputTokens: 10_000_000, conditions: { scenarioId: 'agentic', contextTier: '≤128k', isolatedFromPool: true } }),
    makeV2Batch({ batchId: 'le-5h-2', windowKind: '5h', independentRunId: 'l2', servedModel: claudeModel, inputTokens: 10_000_000, conditions: { scenarioId: 'agentic', contextTier: '≤128k', isolatedFromPool: true } }),
    makeV2Batch({ batchId: 'le-wk-1', windowKind: 'weekly', independentRunId: 'l3', servedModel: claudeModel, inputTokens: 40_000_000, conditions: { scenarioId: 'agentic', contextTier: '≤128k', isolatedFromPool: true } }),
    makeV2Batch({ batchId: 'le-wk-2', windowKind: 'weekly', independentRunId: 'l4', servedModel: claudeModel, inputTokens: 40_000_000, conditions: { scenarioId: 'agentic', contextTier: '≤128k', isolatedFromPool: true } }),
  ];
  const ctxBuilt = buildCalculatorSeedPlans(QUOTA_LEADER_ROWS, bundle.planWindows, bundle.sharedPools, ctxBatches);
  const ctxPlans = ctxBuilt.filter((p) => p.planName === 'Claude Pro' && p.scenarioId === 'agentic');
  assert.equal(ctxPlans.length, 2);
  assert.notEqual(ctxPlans[0].planSlug, ctxPlans[1].planSlug, '">128k" and "≤128k" must have distinct planSlugs');
  assert.notEqual(ctxPlans[0].verifiedCondition?.label, ctxPlans[1].verifiedCondition?.label);

  // Case 2: Pure input vs pure output under identical default contextTier/peakStatus -> distinct planSlugs AND distinct labels
  const mixBatches: LedgerBatchRecord[] = [
    makeV2Batch({ batchId: 'in-5h-1', windowKind: '5h', independentRunId: 'i1', servedModel: claudeModel, tokensConsumed: { input: 10_000_000, cacheRead: 0, cacheWrite: 0, output: 0 } }),
    makeV2Batch({ batchId: 'in-5h-2', windowKind: '5h', independentRunId: 'i2', servedModel: claudeModel, tokensConsumed: { input: 10_000_000, cacheRead: 0, cacheWrite: 0, output: 0 } }),
    makeV2Batch({ batchId: 'in-wk-1', windowKind: 'weekly', independentRunId: 'i3', servedModel: claudeModel, tokensConsumed: { input: 40_000_000, cacheRead: 0, cacheWrite: 0, output: 0 } }),
    makeV2Batch({ batchId: 'in-wk-2', windowKind: 'weekly', independentRunId: 'i4', servedModel: claudeModel, tokensConsumed: { input: 40_000_000, cacheRead: 0, cacheWrite: 0, output: 0 } }),
    makeV2Batch({ batchId: 'out-5h-1', windowKind: '5h', independentRunId: 'o1', servedModel: claudeModel, tokensConsumed: { input: 0, cacheRead: 0, cacheWrite: 0, output: 1_000_000 } }),
    makeV2Batch({ batchId: 'out-5h-2', windowKind: '5h', independentRunId: 'o2', servedModel: claudeModel, tokensConsumed: { input: 0, cacheRead: 0, cacheWrite: 0, output: 1_000_000 } }),
    makeV2Batch({ batchId: 'out-wk-1', windowKind: 'weekly', independentRunId: 'o3', servedModel: claudeModel, tokensConsumed: { input: 0, cacheRead: 0, cacheWrite: 0, output: 4_000_000 } }),
    makeV2Batch({ batchId: 'out-wk-2', windowKind: 'weekly', independentRunId: 'o4', servedModel: claudeModel, tokensConsumed: { input: 0, cacheRead: 0, cacheWrite: 0, output: 4_000_000 } }),
  ];
  const mixBuilt = buildCalculatorSeedPlans(QUOTA_LEADER_ROWS, bundle.planWindows, bundle.sharedPools, mixBatches);
  const mixPlans = mixBuilt.filter((p) => p.planName === 'Claude Pro' && p.scenarioId === 'agentic');
  assert.equal(mixPlans.length, 2);
  assert.notEqual(mixPlans[0].planSlug, mixPlans[1].planSlug);
  const labels = new Set(mixPlans.map((p) => p.verifiedCondition?.label));
  assert.ok(labels.has('100% in'), 'pure-input plan must display 100% in');
  assert.ok(labels.has('100% out'), 'pure-output plan must display 100% out');
});

test('Codex PR #534 R4 P1 & P2: nearly identical mixes differing by 1e-7 produce distinct planSlugs AND distinct selector labels', () => {
  const bundle = loadQuotaLedgerBundle();
  const claudeModel = QUOTA_LEADER_ROWS.find((r) => r.plan === 'Claude Pro' && r.mix === 'agentic')!.model;

  // Group A: 100% input (0% output)
  // Group B: 99.99999% input / 0.00001% output (differs by 2e-5 L1, > 1e-9, previously collided at .toFixed(6) & .toFixed(2))
  // Even closer: 10_000_000_000 input + 10 output -> outputPct = 1e-7 (differs by 2e-7 L1, > 1e-9, collides at .toFixed(6)!)
  const nearMixBatches: LedgerBatchRecord[] = [
    makeV2Batch({ batchId: 'nm-a-5h-1', windowKind: '5h', independentRunId: 'na1', servedModel: claudeModel, tokensConsumed: { input: 10_000_000, cacheRead: 0, cacheWrite: 0, output: 0 } }),
    makeV2Batch({ batchId: 'nm-a-5h-2', windowKind: '5h', independentRunId: 'na2', servedModel: claudeModel, tokensConsumed: { input: 10_000_000, cacheRead: 0, cacheWrite: 0, output: 0 } }),
    makeV2Batch({ batchId: 'nm-a-wk-1', windowKind: 'weekly', independentRunId: 'na3', servedModel: claudeModel, tokensConsumed: { input: 40_000_000, cacheRead: 0, cacheWrite: 0, output: 0 } }),
    makeV2Batch({ batchId: 'nm-a-wk-2', windowKind: 'weekly', independentRunId: 'na4', servedModel: claudeModel, tokensConsumed: { input: 40_000_000, cacheRead: 0, cacheWrite: 0, output: 0 } }),
    makeV2Batch({ batchId: 'nm-b-5h-1', windowKind: '5h', independentRunId: 'nb1', servedModel: claudeModel, tokensConsumed: { input: 999_999, cacheRead: 0, cacheWrite: 0, output: 0.001 } }),
    makeV2Batch({ batchId: 'nm-b-5h-2', windowKind: '5h', independentRunId: 'nb2', servedModel: claudeModel, tokensConsumed: { input: 999_999, cacheRead: 0, cacheWrite: 0, output: 0.001 } }),
    makeV2Batch({ batchId: 'nm-b-wk-1', windowKind: 'weekly', independentRunId: 'nb3', servedModel: claudeModel, tokensConsumed: { input: 3_999_996, cacheRead: 0, cacheWrite: 0, output: 0.004 } }),
    makeV2Batch({ batchId: 'nm-b-wk-2', windowKind: 'weekly', independentRunId: 'nb4', servedModel: claudeModel, tokensConsumed: { input: 3_999_996, cacheRead: 0, cacheWrite: 0, output: 0.004 } }),
  ];

  const built = buildCalculatorSeedPlans(QUOTA_LEADER_ROWS, bundle.planWindows, bundle.sharedPools, nearMixBatches);
  const plans = built.filter((p) => p.planName === 'Claude Pro' && p.scenarioId === 'agentic');
  assert.equal(plans.length, 2);
  assert.notEqual(plans[0].planSlug, plans[1].planSlug, 'near mixes differing by >1e-9 must never share planSlug');
  assert.notEqual(plans[0].verifiedCondition?.label, plans[1].verifiedCondition?.label, 'near mixes must never share display label');

  // Multi-group stress check (Codex #534 R5 suggestion): 4 closely spaced mixes (outputPct = 0, 1e-8, 1e-6, 1e-4; all > 1e-9 L1)
  const epsilons = [0, 1e-3, 1e-1, 10];
  const fourMixBatches: LedgerBatchRecord[] = epsilons.flatMap((outTok, idx) => [
    makeV2Batch({ batchId: `f-${idx}-5h-1`, windowKind: '5h', independentRunId: `f${idx}-1`, servedModel: claudeModel, tokensConsumed: { input: 10_000_000 - outTok, cacheRead: 0, cacheWrite: 0, output: outTok } }),
    makeV2Batch({ batchId: `f-${idx}-5h-2`, windowKind: '5h', independentRunId: `f${idx}-2`, servedModel: claudeModel, tokensConsumed: { input: 10_000_000 - outTok, cacheRead: 0, cacheWrite: 0, output: outTok } }),
    makeV2Batch({ batchId: `f-${idx}-wk-1`, windowKind: 'weekly', independentRunId: `f${idx}-3`, servedModel: claudeModel, tokensConsumed: { input: 40_000_000 - 4 * outTok, cacheRead: 0, cacheWrite: 0, output: 4 * outTok } }),
    makeV2Batch({ batchId: `f-${idx}-wk-2`, windowKind: 'weekly', independentRunId: `f${idx}-4`, servedModel: claudeModel, tokensConsumed: { input: 40_000_000 - 4 * outTok, cacheRead: 0, cacheWrite: 0, output: 4 * outTok } }),
  ]);
  const fourBuilt = buildCalculatorSeedPlans(QUOTA_LEADER_ROWS, bundle.planWindows, bundle.sharedPools, fourMixBatches);
  const fourPlans = fourBuilt.filter((p) => p.planName === 'Claude Pro' && p.scenarioId === 'agentic');
  assert.equal(fourPlans.length, 4);
  assert.equal(new Set(fourPlans.map((p) => p.planSlug)).size, 4);
  assert.equal(new Set(fourPlans.map((p) => p.verifiedCondition?.label)).size, 4);
});
