import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeBreakeven,
  evaluateByBudget,
  evaluateByTargetUsage,
  evaluatePaygChannels,
  type PaygChannelInput,
  type PlanCapacityInput,
} from './calculator';
import { STANDARD_MIXES_V2, type EffectiveMonthlyCapResult } from './engine';

const paidChannel: PaygChannelInput = {
  providerSlug: 'official-a',
  providerName: 'Official A',
  modelSlug: 'model-x',
  prices: { input: 1, cacheRead: 1, cacheWrite: 1, cacheWriteBasis: 'official_equals_input', output: 1 },
  verifiedAt: '2026-12-24',
  sourceUrl: 'https://example.com/pricing',
};

const missingCwChannel: PaygChannelInput = {
  providerSlug: 'cheap-no-cw',
  providerName: 'Cheap No CW',
  modelSlug: 'model-x',
  prices: { input: 0.2, cacheRead: 0.2, output: 0.2 }, // missing cacheWrite
  verifiedAt: '2026-12-24',
  sourceUrl: 'https://example.com/cheap',
};

const freeChannel: PaygChannelInput = {
  providerSlug: 'free-tier',
  providerName: 'Free Tier',
  modelSlug: 'model-x',
  prices: { input: 0, cacheRead: 0, cacheWrite: 0, cacheWriteBasis: 'official_equals_input', output: 0 },
  freeMonthlyTokenCap: 1e6,
  verifiedAt: '2026-12-24',
  sourceUrl: 'https://example.com/free',
};

function completeCap(low: number, high: number): EffectiveMonthlyCapResult {
  return {
    coverage: 'complete',
    effectiveTokens: { low, high },
    possibleBindingWindows: ['weekly'],
    monthlyBasis: 'projected_from_weekly',
    projectedByWindow: { weekly: { low, high } },
  };
}

function partialCap(high: number): EffectiveMonthlyCapResult {
  return {
    coverage: 'partial',
    effectiveTokens: { low: null, high },
    possibleBindingWindows: ['weekly', 'unmeasured_window'],
    monthlyBasis: 'projected_from_weekly',
    projectedByWindow: { weekly: { low: high * 0.8, high } },
  };
}

test('Codex A3 counterexample: $200 plan with 500M cap at 20M actual usage costs $10/M, NOT $0.4/M', () => {
  const plan200: PlanCapacityInput = {
    planSlug: 'ultra-200',
    planName: 'Ultra $200',
    providerName: 'Vendor',
    servedModel: 'model-x',
    scenarioId: 'coding',
    monthlyFeeUsd: 200,
    allowOverageApi: true,
    evidenceQuality: 'v2_multi_batch_verified',
    effectiveCap: completeCap(500e6, 500e6),
  };

  const report = evaluateByTargetUsage({
    targetMonthlyTokens: 20e6,
    plans: [plan200],
    channels: [paidChannel],
    mix: STANDARD_MIXES_V2.coding_high_cache_no_write,
  });

  assert.equal(report.paygTotalCostUsd, 20);
  const res = report.recommendedPlans[0];
  assert.equal(res.totalCostUsd.low, 200);
  assert.equal(res.actualUnitPricePerMTok.low, 10); // $200 / 20M = $10/M
  assert.ok(Math.abs(res.fullUtilizationUnitPricePerMTok.low! - 0.4) < 1e-12); // $200 / 500M = $0.4/M
  assert.equal(res.paygComparison, 'more_expensive_than_payg');
  assert.equal(res.breakeven.breakevenTokens, 200e6);
});

test('overage formula F + max(0, T - C) * P / 1e6 computes both ends of interval and strict savings condition', () => {
  const plan: PlanCapacityInput = {
    planSlug: 'pro-20',
    planName: 'Pro $20',
    providerName: 'Vendor',
    servedModel: 'model-x',
    scenarioId: 'coding',
    monthlyFeeUsd: 20,
    allowOverageApi: true,
    evidenceQuality: 'v2_multi_batch_verified',
    effectiveCap: completeCap(30e6, 50e6),
  };

  const report = evaluateByTargetUsage({
    targetMonthlyTokens: 60e6,
    plans: [plan],
    channels: [paidChannel], // P = $1/M
    mix: STANDARD_MIXES_V2.coding_high_cache_no_write,
  });
  const res = report.recommendedPlans[0];
  assert.equal(res.totalCostUsd.low, 30);  // $20 + (60-50)*$1 = $30
  assert.equal(res.totalCostUsd.high, 50); // $20 + (60-30)*$1 = $50
  assert.equal(res.paygComparison, 'strictly_cheaper_than_payg'); // min(60M, 30M)=30M > 20M

  // Exact breakeven at cap=20M -> at_most_breakeven
  const bePlan: PlanCapacityInput = { ...plan, effectiveCap: completeCap(20e6, 20e6) };
  const be = computeBreakeven(20, bePlan.effectiveCap, 1);
  assert.equal(be.verdict, 'at_most_breakeven');
});

test('partial coverage is excluded from deterministic recommendation and nulls conservative cost upper bound', () => {
  const partialPlan: PlanCapacityInput = {
    planSlug: 'partial-plan',
    planName: 'Partial Plan',
    providerName: 'Vendor',
    servedModel: 'model-x',
    scenarioId: 'coding',
    monthlyFeeUsd: 20,
    allowOverageApi: true,
    effectiveCap: partialCap(150e6),
  };

  const report = evaluateByTargetUsage({
    targetMonthlyTokens: 80e6,
    plans: [partialPlan],
    channels: [paidChannel],
    mix: STANDARD_MIXES_V2.coding_high_cache_no_write,
  });

  assert.equal(report.recommendedPlans.length, 0);
  assert.equal(report.unverifiedOrExcludedPlans.length, 1);
  const res = report.unverifiedOrExcludedPlans[0];
  assert.equal(res.status, 'partial_unverified_lower');
  assert.equal(res.totalCostUsd.high, null);
  assert.equal(res.worstCaseCostUsd, 100); // $20 + 80M * $1
});

test('missing cacheWrite channel exits lowest-price ranking when cacheWritePct > 0; free channel preserves paid baseline', () => {
  const withWrite = evaluatePaygChannels([missingCwChannel, paidChannel, freeChannel], STANDARD_MIXES_V2.coding_high_cache_with_write);
  assert.equal(withWrite.incompleteChannels.length, 1);
  assert.equal(withWrite.incompleteChannels[0].channel.providerSlug, 'cheap-no-cw');
  assert.equal(withWrite.bestPaidChannel?.channel.providerSlug, 'official-a');
  assert.equal(withWrite.freeConditionalChannels.length, 1);

  // Free channel does NOT zero out paid baseline for 20M usage
  const report = evaluateByTargetUsage({
    targetMonthlyTokens: 20e6,
    plans: [],
    channels: [freeChannel, paidChannel],
    mix: STANDARD_MIXES_V2.coding_high_cache_no_write,
  });
  assert.equal(report.hasConditionalFreeOption, true);
  assert.equal(report.paygTotalCostUsd, 20);
});

test('handles T = 0 without dividing by zero and folds over-budget plans in budget view', () => {
  const plan50: PlanCapacityInput = {
    planSlug: 'p50', planName: 'Plan $50', providerName: 'V', servedModel: 'm',
    scenarioId: 'c', monthlyFeeUsd: 50, allowOverageApi: false,
    evidenceQuality: 'v2_multi_batch_verified',
    effectiveCap: completeCap(100e6, 120e6),
  };
  const plan200: PlanCapacityInput = {
    ...plan50, planSlug: 'p200', planName: 'Plan $200', monthlyFeeUsd: 200,
  };

  const zeroUsage = evaluateByTargetUsage({
    targetMonthlyTokens: 0,
    plans: [plan50],
    channels: [paidChannel],
    mix: STANDARD_MIXES_V2.coding_high_cache_no_write,
  });
  assert.equal(zeroUsage.unverifiedOrExcludedPlans[0].status, 'zero_usage_not_needed');
  assert.equal(zeroUsage.unverifiedOrExcludedPlans[0].actualUnitPricePerMTok.low, null);

  const budget = evaluateByBudget({
    monthlyBudgetUsd: 60,
    spendRemainderOnApi: true,
    plans: [plan50, plan200],
    channels: [paidChannel],
    mix: STANDARD_MIXES_V2.coding_high_cache_no_write,
  });
  assert.equal(budget.withinBudgetCompletePlans.length, 1);
  assert.equal(budget.withinBudgetCompletePlans[0].usableTokens.low, 110e6); // 100M + $10/$1 = 110M
  assert.equal(budget.overBudgetPlans.length, 1);
  assert.equal(budget.overBudgetPlans[0].plan.planSlug, 'p200');
});

test('Codex #531 R2 P2: omitted evidenceQuality fails closed to conditional (excluded from deterministic recommendation)', () => {
  const unlabelledPlan: PlanCapacityInput = {
    planSlug: 'unlabelled',
    planName: 'Unlabelled Plan',
    providerName: 'Vendor',
    servedModel: 'model-x',
    scenarioId: 'coding',
    monthlyFeeUsd: 20,
    allowOverageApi: true,
    effectiveCap: completeCap(100e6, 120e6),
  };

  const usage = evaluateByTargetUsage({
    targetMonthlyTokens: 50e6,
    plans: [unlabelledPlan],
    channels: [paidChannel],
    mix: STANDARD_MIXES_V2.coding_high_cache_no_write,
  });
  assert.equal(usage.recommendedPlans.length, 0);
  assert.equal(usage.unverifiedOrExcludedPlans.length, 1);
  assert.equal(usage.unverifiedOrExcludedPlans[0].eligibleForDeterministicRecommendation, false);

  const budget = evaluateByBudget({
    monthlyBudgetUsd: 50,
    spendRemainderOnApi: true,
    plans: [unlabelledPlan],
    channels: [paidChannel],
    mix: STANDARD_MIXES_V2.coding_high_cache_no_write,
  });
  assert.equal(budget.withinBudgetCompletePlans[0].beatsPaygGuaranteed, false);
});

test('channel quality gating: flagged_mismatch channels unconditionally exit ranking; verifiedChannelsOnly excludes unverified channels', () => {
  const cheapFlaggedPaid: PaygChannelInput = {
    providerSlug: 'suspect-relay',
    providerName: 'Suspect Relay',
    modelSlug: 'model-x',
    prices: { input: 0.01, cacheRead: 0.01, cacheWrite: 0.01, cacheWriteBasis: 'official_equals_input', output: 0.01 },
    verificationStatus: 'flagged_mismatch',
    verifiedAt: '2026-12-24',
    sourceUrl: 'https://example.com/suspect',
  };
  const flaggedFree: PaygChannelInput = {
    ...freeChannel,
    providerSlug: 'suspect-free',
    verificationStatus: 'flagged_mismatch',
  };
  const verifiedPaid: PaygChannelInput = {
    ...paidChannel,
    providerSlug: 'verified-official',
    prices: { input: 2, cacheRead: 2, cacheWrite: 2, cacheWriteBasis: 'official_equals_input', output: 2 },
    verificationStatus: 'verified_authentic',
  };

  // Default mode: flagged_mismatch (both paid and free) MUST be excluded; unverified paidChannel ($1) still ranks
  const defaultEval = evaluatePaygChannels(
    [cheapFlaggedPaid, flaggedFree, paidChannel, verifiedPaid],
    STANDARD_MIXES_V2.coding_high_cache_no_write,
  );
  assert.equal(defaultEval.flaggedMismatchChannels.length, 2);
  assert.equal(defaultEval.freeConditionalChannels.length, 0);
  assert.equal(defaultEval.bestPaidChannel?.channel.providerSlug, 'official-a');

  // Strict verified-only mode: unverified (including omitted verificationStatus) exits ranking, leaving verifiedPaid ($2)
  const strictUsage = evaluateByTargetUsage({
    targetMonthlyTokens: 20e6,
    plans: [],
    channels: [cheapFlaggedPaid, paidChannel, verifiedPaid],
    mix: STANDARD_MIXES_V2.coding_high_cache_no_write,
    verifiedChannelsOnly: true,
  });
  assert.equal(strictUsage.paygBaseline.flaggedMismatchChannels.length, 1);
  assert.equal(strictUsage.paygBaseline.unverifiedExcludedChannels.length, 1);
  assert.equal(strictUsage.paygBaseline.bestPaidChannel?.channel.providerSlug, 'verified-official');
  assert.equal(strictUsage.paygTotalCostUsd, 40); // 20M * $2/M

  // If no verified channel exists under verifiedChannelsOnly, PAYG baseline is null
  const noVerifiedBudget = evaluateByBudget({
    monthlyBudgetUsd: 100,
    spendRemainderOnApi: true,
    plans: [],
    channels: [cheapFlaggedPaid, paidChannel],
    mix: STANDARD_MIXES_V2.coding_high_cache_no_write,
    verifiedChannelsOnly: true,
  });
  assert.equal(noVerifiedBudget.paygTokens, null);
});
