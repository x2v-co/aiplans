import {
  blendedPricePerMTokV2,
  realUnitPrice,
  validateMixV2,
  type EffectiveMonthlyCapResult,
  type ListPricesV2,
  type UsageMixV2,
} from './engine';

export type ChannelVerificationStatus = 'verified_authentic' | 'unverified' | 'flagged_mismatch';

export type PaygChannelInput = {
  providerSlug: string;
  providerName: string;
  modelSlug: string;
  prices: ListPricesV2;
  /** Optional disclosed free monthly token allowance if price is $0. */
  freeMonthlyTokenCap?: number | null;
  /**
   * Model-detector verification status (Track B).
   * - `flagged_mismatch`: unconditionally excluded from lowest-price PAYG rankings.
   * - `unverified` (default when omitted): allowed unless `verifiedOnly` is enabled.
   * - `verified_authentic`: passed independent blind verification gate.
   */
  verificationStatus?: ChannelVerificationStatus;
  verifiedAt: string;
  sourceUrl: string;
};

export type EvidenceQuality = 'v2_multi_batch_verified' | 'legacy_single_account_conditional';

export type CapacityProjectionBasis =
  | 'native_exact_mix'
  | 'verified_official_snapshot_extrapolation'
  | 'manual_q_conditional';

export type PlanCapacityInput = {
  planSlug: string;
  planName: string;
  providerName: string;
  servedModel: string;
  scenarioId: string;
  monthlyFeeUsd: number;
  allowOverageApi: boolean;
  sharedPoolId?: string;
  /** Fail-closed: defaults to legacy_single_account_conditional when omitted. */
  evidenceQuality?: EvidenceQuality;
  /**
   * How the plan's token capacity was derived.
   * Manual user-entered Q (`manual_q_conditional`) is NEVER eligible for deterministic/guaranteed claims.
   */
  projectionBasis?: CapacityProjectionBasis;
  hasRoughWindow?: boolean;
  effectiveCap: EffectiveMonthlyCapResult;
};

export type EvaluatedPaygChannel = {
  channel: PaygChannelInput;
  status:
    | 'paid_ok'
    | 'free_conditional'
    | 'incomplete_missing_cache_write'
    | 'excluded_flagged_mismatch'
    | 'excluded_unverified';
  blendedPricePerMTok: number | null;
};

export type PaygBaselineSummary = {
  bestPaidChannel: EvaluatedPaygChannel | null;
  paidChannelsRanked: EvaluatedPaygChannel[];
  freeConditionalChannels: EvaluatedPaygChannel[];
  incompleteChannels: EvaluatedPaygChannel[];
  flaggedMismatchChannels: EvaluatedPaygChannel[];
  unverifiedExcludedChannels: EvaluatedPaygChannel[];
};

export function evaluatePaygChannels(
  channels: readonly PaygChannelInput[],
  mix: UsageMixV2,
  options?: { verifiedOnly?: boolean },
): PaygBaselineSummary {
  validateMixV2(mix);

  const paid: EvaluatedPaygChannel[] = [];
  const free: EvaluatedPaygChannel[] = [];
  const incomplete: EvaluatedPaygChannel[] = [];
  const flaggedMismatch: EvaluatedPaygChannel[] = [];
  const unverifiedExcluded: EvaluatedPaygChannel[] = [];
  const verifiedOnly = Boolean(options?.verifiedOnly);

  for (const channel of channels) {
    const verificationStatus: ChannelVerificationStatus = channel.verificationStatus ?? 'unverified';
    if (verificationStatus === 'flagged_mismatch') {
      flaggedMismatch.push({ channel, status: 'excluded_flagged_mismatch', blendedPricePerMTok: null });
      continue;
    }
    if (verifiedOnly && verificationStatus !== 'verified_authentic') {
      unverifiedExcluded.push({ channel, status: 'excluded_unverified', blendedPricePerMTok: null });
      continue;
    }

    const res = blendedPricePerMTokV2(channel.prices, mix);
    if (res.status !== 'ok') {
      incomplete.push({ channel, status: 'incomplete_missing_cache_write', blendedPricePerMTok: null });
      continue;
    }
    if (res.pricePerMTok === 0) {
      free.push({ channel, status: 'free_conditional', blendedPricePerMTok: 0 });
    } else {
      paid.push({ channel, status: 'paid_ok', blendedPricePerMTok: res.pricePerMTok });
    }
  }

  paid.sort((a, b) => (a.blendedPricePerMTok! - b.blendedPricePerMTok!) || a.channel.providerSlug.localeCompare(b.channel.providerSlug));

  return {
    bestPaidChannel: paid[0] ?? null,
    paidChannelsRanked: paid,
    freeConditionalChannels: free,
    incompleteChannels: incomplete,
    flaggedMismatchChannels: flaggedMismatch,
    unverifiedExcludedChannels: unverifiedExcluded,
  };
}

export type BreakevenVerdict =
  | 'no_paid_payg_baseline'
  | 'zero_fee_plan'
  | 'unknown_capacity'
  | 'partial_capacity_unverified'
  | 'reachable_within_cap'
  | 'borderline'
  | 'at_most_breakeven'
  | 'never_beats_payg';

export type BreakevenAnalysis = {
  breakevenTokens: number | null;
  verdict: BreakevenVerdict;
};

export function computeBreakeven(
  monthlyFeeUsd: number,
  effectiveCap: EffectiveMonthlyCapResult,
  bestPaidPricePerMTok: number | null,
): BreakevenAnalysis {
  if (!Number.isFinite(monthlyFeeUsd) || monthlyFeeUsd < 0) {
    throw new RangeError('monthlyFeeUsd must be finite and nonnegative');
  }
  if (monthlyFeeUsd === 0) {
    return { breakevenTokens: 0, verdict: 'zero_fee_plan' };
  }
  if (bestPaidPricePerMTok === null || bestPaidPricePerMTok <= 0) {
    return { breakevenTokens: null, verdict: 'no_paid_payg_baseline' };
  }

  const breakevenTokens = (monthlyFeeUsd / bestPaidPricePerMTok) * 1e6;

  if (effectiveCap.coverage === 'unknown' || effectiveCap.effectiveTokens.high === null) {
    return { breakevenTokens, verdict: 'unknown_capacity' };
  }
  if (effectiveCap.coverage === 'partial' || effectiveCap.effectiveTokens.low === null) {
    if (effectiveCap.effectiveTokens.high < breakevenTokens) {
      return { breakevenTokens, verdict: 'never_beats_payg' };
    }
    return { breakevenTokens, verdict: 'partial_capacity_unverified' };
  }

  const { low, high } = effectiveCap.effectiveTokens;
  if (high < breakevenTokens - 1e-6) {
    return { breakevenTokens, verdict: 'never_beats_payg' };
  }
  if (Math.abs(high - breakevenTokens) <= 1e-6) {
    return { breakevenTokens, verdict: 'at_most_breakeven' };
  }
  if (low >= breakevenTokens) {
    return { breakevenTokens, verdict: 'reachable_within_cap' };
  }
  return { breakevenTokens, verdict: 'borderline' };
}

export type UsagePlanDecisionStatus =
  | 'zero_usage_not_needed'
  | 'unmeasured'
  | 'partial_unverified_lower'
  | 'covered'
  | 'uncertain_coverage'
  | 'insufficient_capacity'
  | 'covered_with_overage';

export type PaygComparisonVerdict =
  | 'no_paid_payg_baseline'
  | 'zero_usage'
  | 'unverified_capacity'
  | 'cannot_cover'
  | 'strictly_cheaper_than_payg'
  | 'may_save_depending_on_cap'
  | 'at_most_breakeven'
  | 'more_expensive_than_payg';

export type UsagePlanEvaluation = {
  plan: PlanCapacityInput;
  status: UsagePlanDecisionStatus;
  eligibleForDeterministicRecommendation: boolean;
  /** Actual monthly total cost range (USD). High is null when partial coverage cannot guarantee a lower cap. */
  totalCostUsd: { low: number | null; high: number | null };
  /** Worst-case cost if unmeasured window approaches 0 under partial coverage with API overage. */
  worstCaseCostUsd: number | null;
  /** Actual effective unit price (USD / MTok) for the user's target usage T. */
  actualUnitPricePerMTok: { low: number | null; high: number | null };
  /** Full-utilization amortized unit price (USD / MTok) at plan capacity. */
  fullUtilizationUnitPricePerMTok: { low: number | null; high: number | null };
  /** Coverage ratio min(1, C / T). */
  coverageRatio: { low: number | null; high: number | null };
  /** API overage cost range (USD). */
  overageCostUsd: { low: number | null; high: number | null };
  paygComparison: PaygComparisonVerdict;
  breakeven: BreakevenAnalysis;
};

export type UsageDecisionReport = {
  targetMonthlyTokens: number;
  paygBaseline: PaygBaselineSummary;
  paygTotalCostUsd: number | null;
  hasConditionalFreeOption: boolean;
  recommendedPlans: UsagePlanEvaluation[];
  unverifiedOrExcludedPlans: UsagePlanEvaluation[];
};

export function evaluateByTargetUsage(params: {
  targetMonthlyTokens: number;
  plans: readonly PlanCapacityInput[];
  channels: readonly PaygChannelInput[];
  mix: UsageMixV2;
  verifiedChannelsOnly?: boolean;
}): UsageDecisionReport {
  const { targetMonthlyTokens, plans, channels, mix, verifiedChannelsOnly } = params;
  if (!Number.isFinite(targetMonthlyTokens) || targetMonthlyTokens < 0) {
    throw new RangeError('targetMonthlyTokens must be finite and nonnegative');
  }

  const paygBaseline = evaluatePaygChannels(channels, mix, { verifiedOnly: verifiedChannelsOnly });
  const P = paygBaseline.bestPaidChannel?.blendedPricePerMTok ?? null;
  const paygTotalCostUsd = P !== null ? (targetMonthlyTokens * P) / 1e6 : null;
  const hasConditionalFreeOption = paygBaseline.freeConditionalChannels.length > 0;

  const evaluated: UsagePlanEvaluation[] = plans.map((plan) => {
    const F = plan.monthlyFeeUsd;
    const cap = plan.effectiveCap;
    const breakeven = computeBreakeven(F, cap, P);
    const evidenceStrong =
      (plan.evidenceQuality ?? 'legacy_single_account_conditional') === 'v2_multi_batch_verified'
      && !plan.hasRoughWindow
      && plan.projectionBasis !== 'manual_q_conditional';

    const fullUtilizationUnitPricePerMTok = {
      low: cap.effectiveTokens.high !== null && cap.effectiveTokens.high > 0 ? realUnitPrice(F, cap.effectiveTokens.high) : null,
      high: cap.effectiveTokens.low !== null && cap.effectiveTokens.low > 0 ? realUnitPrice(F, cap.effectiveTokens.low) : null,
    };

    if (targetMonthlyTokens === 0) {
      return {
        plan,
        status: 'zero_usage_not_needed',
        eligibleForDeterministicRecommendation: F === 0,
        totalCostUsd: { low: F, high: F },
        worstCaseCostUsd: F,
        actualUnitPricePerMTok: { low: null, high: null },
        fullUtilizationUnitPricePerMTok,
        coverageRatio: { low: null, high: null },
        overageCostUsd: { low: 0, high: 0 },
        paygComparison: 'zero_usage',
        breakeven,
      };
    }

    if (cap.coverage === 'unknown' || cap.effectiveTokens.high === null) {
      return {
        plan,
        status: 'unmeasured',
        eligibleForDeterministicRecommendation: false,
        totalCostUsd: { low: null, high: null },
        worstCaseCostUsd: null,
        actualUnitPricePerMTok: { low: null, high: null },
        fullUtilizationUnitPricePerMTok,
        coverageRatio: { low: null, high: null },
        overageCostUsd: { low: null, high: null },
        paygComparison: 'unverified_capacity',
        breakeven,
      };
    }

    const cHigh = cap.effectiveTokens.high;
    const cLow = cap.effectiveTokens.low;

    // Partial coverage: lower bound is null -> NEVER eligible for deterministic recommendation
    if (cap.coverage === 'partial' || cLow === null) {
      const overageLow = plan.allowOverageApi && P !== null ? (Math.max(0, targetMonthlyTokens - cHigh) * P) / 1e6 : null;
      const totalLow = plan.allowOverageApi
        ? (overageLow !== null ? F + overageLow : null)
        : (targetMonthlyTokens <= cHigh ? F : null);
      const worstCaseCostUsd = plan.allowOverageApi && P !== null ? F + (targetMonthlyTokens * P) / 1e6 : null;
      return {
        plan,
        status: 'partial_unverified_lower',
        eligibleForDeterministicRecommendation: false,
        totalCostUsd: { low: totalLow, high: null },
        worstCaseCostUsd,
        actualUnitPricePerMTok: {
          low: totalLow !== null ? realUnitPrice(totalLow, targetMonthlyTokens) : null,
          high: null,
        },
        fullUtilizationUnitPricePerMTok,
        coverageRatio: { low: null, high: Math.min(1, cHigh / targetMonthlyTokens) },
        overageCostUsd: { low: overageLow, high: null },
        paygComparison: 'unverified_capacity',
        breakeven,
      };
    }

    // Complete coverage: both cLow and cHigh are finite
    const covLow = Math.min(1, cLow / targetMonthlyTokens);
    const covHigh = Math.min(1, cHigh / targetMonthlyTokens);

    if (!plan.allowOverageApi) {
      if (targetMonthlyTokens > cHigh) {
        return {
          plan,
          status: 'insufficient_capacity',
          eligibleForDeterministicRecommendation: false,
          totalCostUsd: { low: null, high: null },
          worstCaseCostUsd: null,
          actualUnitPricePerMTok: { low: null, high: null },
          fullUtilizationUnitPricePerMTok,
          coverageRatio: { low: covLow, high: covHigh },
          overageCostUsd: { low: null, high: null },
          paygComparison: 'cannot_cover',
          breakeven,
        };
      }
      const coveredGuaranteed = targetMonthlyTokens <= cLow;
      const unitActual = realUnitPrice(F, targetMonthlyTokens);
      let paygComparison: PaygComparisonVerdict = 'no_paid_payg_baseline';
      if (paygTotalCostUsd !== null) {
        if (!coveredGuaranteed) paygComparison = 'unverified_capacity';
        else if (F < paygTotalCostUsd - 1e-9) paygComparison = 'strictly_cheaper_than_payg';
        else if (Math.abs(F - paygTotalCostUsd) <= 1e-9) paygComparison = 'at_most_breakeven';
        else paygComparison = 'more_expensive_than_payg';
      }
      return {
        plan,
        status: coveredGuaranteed ? 'covered' : 'uncertain_coverage',
        eligibleForDeterministicRecommendation: coveredGuaranteed && evidenceStrong,
        totalCostUsd: { low: F, high: F },
        worstCaseCostUsd: F,
        actualUnitPricePerMTok: { low: unitActual, high: unitActual },
        fullUtilizationUnitPricePerMTok,
        coverageRatio: { low: covLow, high: covHigh },
        overageCostUsd: { low: 0, high: 0 },
        paygComparison,
        breakeven,
      };
    }

    // Complete coverage + API overage allowed
    if (P === null) {
      const coveredGuaranteed = targetMonthlyTokens <= cLow;
      return {
        plan,
        status: coveredGuaranteed ? 'covered' : (targetMonthlyTokens <= cHigh ? 'uncertain_coverage' : 'insufficient_capacity'),
        eligibleForDeterministicRecommendation: coveredGuaranteed && evidenceStrong,
        totalCostUsd: coveredGuaranteed ? { low: F, high: F } : { low: targetMonthlyTokens <= cHigh ? F : null, high: null },
        worstCaseCostUsd: coveredGuaranteed ? F : null,
        actualUnitPricePerMTok: coveredGuaranteed ? { low: realUnitPrice(F, targetMonthlyTokens), high: realUnitPrice(F, targetMonthlyTokens) } : { low: null, high: null },
        fullUtilizationUnitPricePerMTok,
        coverageRatio: { low: covLow, high: covHigh },
        overageCostUsd: { low: null, high: null },
        paygComparison: 'no_paid_payg_baseline',
        breakeven,
      };
    }

    const overageLow = (Math.max(0, targetMonthlyTokens - cHigh) * P) / 1e6;
    const overageHigh = (Math.max(0, targetMonthlyTokens - cLow) * P) / 1e6;
    const totalLow = F + overageLow;
    const totalHigh = F + overageHigh;

    // Strictly cheaper than PAYG iff min(T, C) > F * 1e6 / P
    const beTokens = (F * 1e6) / P;
    const effMinLow = Math.min(targetMonthlyTokens, cLow);
    const effMinHigh = Math.min(targetMonthlyTokens, cHigh);
    let paygComparison: PaygComparisonVerdict;
    if (effMinLow > beTokens + 1e-6) {
      paygComparison = 'strictly_cheaper_than_payg';
    } else if (effMinHigh > beTokens + 1e-6) {
      paygComparison = 'may_save_depending_on_cap';
    } else if (Math.abs(effMinHigh - beTokens) <= 1e-6) {
      paygComparison = 'at_most_breakeven';
    } else {
      paygComparison = 'more_expensive_than_payg';
    }

    return {
      plan,
      status: targetMonthlyTokens <= cLow ? 'covered' : 'covered_with_overage',
      eligibleForDeterministicRecommendation: evidenceStrong,
      totalCostUsd: { low: totalLow, high: totalHigh },
      worstCaseCostUsd: totalHigh,
      actualUnitPricePerMTok: {
        low: realUnitPrice(totalLow, targetMonthlyTokens),
        high: realUnitPrice(totalHigh, targetMonthlyTokens),
      },
      fullUtilizationUnitPricePerMTok,
      coverageRatio: { low: covLow, high: covHigh },
      overageCostUsd: { low: overageLow, high: overageHigh },
      paygComparison,
      breakeven,
    };
  });

  const recommendedPlans = evaluated
    .filter((e) => e.eligibleForDeterministicRecommendation)
    .sort((a, b) => (a.totalCostUsd.high ?? Infinity) - (b.totalCostUsd.high ?? Infinity));

  const unverifiedOrExcludedPlans = evaluated.filter((e) => !e.eligibleForDeterministicRecommendation);

  return {
    targetMonthlyTokens,
    paygBaseline,
    paygTotalCostUsd,
    hasConditionalFreeOption,
    recommendedPlans,
    unverifiedOrExcludedPlans,
  };
}

export type BudgetPlanEvaluation = {
  plan: PlanCapacityInput;
  withinBudget: boolean;
  remainderUsd: number;
  usableTokens: { low: number | null; high: number | null };
  beatsPaygGuaranteed: boolean;
};

export type BudgetDecisionReport = {
  monthlyBudgetUsd: number;
  spendRemainderOnApi: boolean;
  paygBaseline: PaygBaselineSummary;
  paygTokens: number | null;
  withinBudgetCompletePlans: BudgetPlanEvaluation[];
  partialCoveragePlans: BudgetPlanEvaluation[];
  overBudgetPlans: BudgetPlanEvaluation[];
};

export function evaluateByBudget(params: {
  monthlyBudgetUsd: number;
  spendRemainderOnApi: boolean;
  plans: readonly PlanCapacityInput[];
  channels: readonly PaygChannelInput[];
  mix: UsageMixV2;
  verifiedChannelsOnly?: boolean;
}): BudgetDecisionReport {
  const { monthlyBudgetUsd, spendRemainderOnApi, plans, channels, mix, verifiedChannelsOnly } = params;
  if (!Number.isFinite(monthlyBudgetUsd) || monthlyBudgetUsd < 0) {
    throw new RangeError('monthlyBudgetUsd must be finite and nonnegative');
  }

  const paygBaseline = evaluatePaygChannels(channels, mix, { verifiedOnly: verifiedChannelsOnly });
  const P = paygBaseline.bestPaidChannel?.blendedPricePerMTok ?? null;
  const paygTokens = P !== null ? (monthlyBudgetUsd / P) * 1e6 : null;

  const withinBudgetCompletePlans: BudgetPlanEvaluation[] = [];
  const partialCoveragePlans: BudgetPlanEvaluation[] = [];
  const overBudgetPlans: BudgetPlanEvaluation[] = [];

  for (const plan of plans) {
    const cap = plan.effectiveCap;
    const withinBudget = plan.monthlyFeeUsd <= monthlyBudgetUsd;
    const remainderUsd = Math.max(0, monthlyBudgetUsd - plan.monthlyFeeUsd);
    const extraTokens = withinBudget && spendRemainderOnApi && P !== null ? (remainderUsd / P) * 1e6 : 0;

    if (!withinBudget) {
      overBudgetPlans.push({
        plan,
        withinBudget: false,
        remainderUsd: 0,
        usableTokens: cap.effectiveTokens,
        beatsPaygGuaranteed: false,
      });
      continue;
    }

    if (cap.coverage === 'unknown' || cap.effectiveTokens.high === null) {
      partialCoveragePlans.push({
        plan,
        withinBudget: true,
        remainderUsd,
        usableTokens: { low: null, high: null },
        beatsPaygGuaranteed: false,
      });
      continue;
    }

    if (cap.coverage === 'partial' || cap.effectiveTokens.low === null) {
      partialCoveragePlans.push({
        plan,
        withinBudget: true,
        remainderUsd,
        usableTokens: { low: null, high: cap.effectiveTokens.high + extraTokens },
        beatsPaygGuaranteed: false,
      });
      continue;
    }

    const low = cap.effectiveTokens.low + extraTokens;
    const high = cap.effectiveTokens.high + extraTokens;
    const evidenceStrong =
      (plan.evidenceQuality ?? 'legacy_single_account_conditional') === 'v2_multi_batch_verified'
      && !plan.hasRoughWindow
      && plan.projectionBasis !== 'manual_q_conditional';
    withinBudgetCompletePlans.push({
      plan,
      withinBudget: true,
      remainderUsd,
      usableTokens: { low, high },
      // Never claim "guaranteed > PAYG" on legacy single-account / rough conditional measurements.
      beatsPaygGuaranteed: evidenceStrong && paygTokens !== null && low > paygTokens,
    });
  }

  withinBudgetCompletePlans.sort((a, b) => (b.usableTokens.low ?? 0) - (a.usableTokens.low ?? 0));
  overBudgetPlans.sort((a, b) => a.plan.monthlyFeeUsd - b.plan.monthlyFeeUsd);

  return {
    monthlyBudgetUsd,
    spendRemainderOnApi,
    paygBaseline,
    paygTokens,
    withinBudgetCompletePlans,
    partialCoveragePlans,
    overBudgetPlans,
  };
}
