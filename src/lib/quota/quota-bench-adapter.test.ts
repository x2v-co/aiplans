import assert from 'node:assert/strict';
import test from 'node:test';
import { QUOTA_LEADER_ROWS, type LeaderRow } from '../quota-leaderboard';
import { effectiveMonthlyCapV2, STANDARD_SCHEDULES } from './engine';
import { loadQuotaLedgerBundle } from './ledger';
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
