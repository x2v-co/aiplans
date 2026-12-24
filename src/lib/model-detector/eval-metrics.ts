import type { CombinedIdentityVerdict } from './protocols';

/**
 * Pre-frozen release gate thresholds (Codex R2 + R3):
 * - Independent unit: 1 complete judgment (after dual-engine abstention rules).
 * - Separate denominators per cohort so in-library coverage (>=80%) never conflicts with OOD rejection (>=90%).
 */
export const RELEASE_GATE_THRESHOLDS = Object.freeze({
  pilotMinSamplesPerStratum: 20,
  maxFprWilsonUpper: 0.02,      // <= 2% (at 0 FP requires n >= 189)
  minTprPoint: 0.85,            // >= 85%
  minInLibraryCoverage: 0.80,   // >= 80% on decidable in-library cohorts
  minOodRejectionRate: 0.90,    // >= 90% on claimed-indexed-but-actual-OOD cohort
  z95: 1.959963984540054,
});

export type EvalCohort =
  | 'in_library_genuine'
  | 'in_library_mismatch'
  | 'claimed_indexed_actual_ood'
  | 'claimed_unindexed';

export type EvalSampleRecord = {
  sampleId: string;
  stratum: {
    model: string;
    protocol: string;
    client: string;
  };
  cohort: EvalCohort;
  verdict: CombinedIdentityVerdict | null;
  failureKind: 'none' | 'network_error' | 'invalid_reply' | 'model_abstention';
  tokensUsed: { input: number; output: number };
  estimatedCostUsd: number;
};

export type WilsonInterval = {
  successes: number;
  total: number;
  point: number | null;
  low: number | null;
  high: number | null;
};

/** Two-sided Wilson score interval (default 95%, z ≈ 1.959964). */
export function wilsonInterval(successes: number, total: number, z = RELEASE_GATE_THRESHOLDS.z95): WilsonInterval {
  if (!Number.isInteger(successes) || !Number.isInteger(total) || successes < 0 || total < 0 || successes > total) {
    throw new RangeError(`Invalid Wilson counts: ${successes}/${total}`);
  }
  if (total === 0) {
    return { successes: 0, total: 0, point: null, low: null, high: null };
  }
  const p = successes / total;
  const z2 = z * z;
  const denom = 1 + z2 / total;
  const center = (p + z2 / (2 * total)) / denom;
  const halfWidth = (z * Math.sqrt((p * (1 - p)) / total + z2 / (4 * total * total))) / denom;
  return {
    successes,
    total,
    point: p,
    low: Math.max(0, center - halfWidth),
    high: Math.min(1, center + halfWidth),
  };
}

export type StratumEvaluationSummary = {
  stratumKey: string;
  genuineFpr: WilsonInterval;
  mismatchTpr: WilsonInterval;
  inLibraryCoverage: WilsonInterval;
  oodRejectionRate: WilsonInterval;
  unindexedInterceptRate: WilsonInterval;
  failureBreakdown: {
    networkError: number;
    invalidReply: number;
    modelAbstention: number;
  };
  costSummary: {
    sampleCount: number;
    meanInputTokens: number;
    meanOutputTokens: number;
    meanCostUsd: number;
  };
  gateMode: 'pilot' | 'production_release';
  releaseApproved: boolean;
  blockingReasons: string[];
};

export function evaluateStratumGate(
  stratumKey: string,
  records: readonly EvalSampleRecord[],
  gateMode: 'pilot' | 'production_release' = 'production_release',
): StratumEvaluationSummary {
  const genuine = records.filter((r) => r.cohort === 'in_library_genuine');
  const mismatch = records.filter((r) => r.cohort === 'in_library_mismatch');
  const ood = records.filter((r) => r.cohort === 'claimed_indexed_actual_ood');
  const unindexed = records.filter((r) => r.cohort === 'claimed_unindexed');

  const genuineFp = genuine.filter((r) => r.verdict === 'mismatch').length;
  const mismatchTp = mismatch.filter((r) => r.verdict === 'mismatch').length;

  const inLibraryAll = [...genuine, ...mismatch];
  const inLibraryDecided = inLibraryAll.filter((r) => r.verdict === 'match' || r.verdict === 'mismatch').length;

  const oodRejected = ood.filter((r) => r.verdict === 'inconclusive' || r.verdict === 'unindexed_model').length;
  const unindexedIntercepted = unindexed.filter((r) => r.verdict === 'unindexed_model').length;

  const genuineFpr = wilsonInterval(genuineFp, genuine.length);
  const mismatchTpr = wilsonInterval(mismatchTp, mismatch.length);
  const inLibraryCoverage = wilsonInterval(inLibraryDecided, inLibraryAll.length);
  const oodRejectionRate = wilsonInterval(oodRejected, ood.length);
  const unindexedInterceptRate = wilsonInterval(unindexedIntercepted, unindexed.length);

  const failureBreakdown = {
    networkError: records.filter((r) => r.failureKind === 'network_error').length,
    invalidReply: records.filter((r) => r.failureKind === 'invalid_reply').length,
    modelAbstention: records.filter((r) => r.failureKind === 'model_abstention').length,
  };

  const n = records.length;
  const costSummary = {
    sampleCount: n,
    meanInputTokens: n > 0 ? records.reduce((a, r) => a + r.tokensUsed.input, 0) / n : 0,
    meanOutputTokens: n > 0 ? records.reduce((a, r) => a + r.tokensUsed.output, 0) / n : 0,
    meanCostUsd: n > 0 ? records.reduce((a, r) => a + r.estimatedCostUsd, 0) / n : 0,
  };

  const blockingReasons: string[] = [];
  if (gateMode === 'pilot') {
    if (genuine.length < RELEASE_GATE_THRESHOLDS.pilotMinSamplesPerStratum) {
      blockingReasons.push(`pilot genuine n=${genuine.length} < ${RELEASE_GATE_THRESHOLDS.pilotMinSamplesPerStratum}`);
    }
    blockingReasons.push('pilot mode is observation-only; production identity release requires fixed full-scale gate');
  } else {
    if (genuineFpr.high === null || genuineFpr.high > RELEASE_GATE_THRESHOLDS.maxFprWilsonUpper) {
      blockingReasons.push(`genuine FPR Wilson 95% upper=${genuineFpr.high?.toFixed(4) ?? 'null'} > ${RELEASE_GATE_THRESHOLDS.maxFprWilsonUpper}`);
    }
    if (mismatchTpr.point === null || mismatchTpr.point < RELEASE_GATE_THRESHOLDS.minTprPoint) {
      blockingReasons.push(`mismatch TPR=${mismatchTpr.point?.toFixed(4) ?? 'null'} < ${RELEASE_GATE_THRESHOLDS.minTprPoint}`);
    }
    if (inLibraryCoverage.point === null || inLibraryCoverage.point < RELEASE_GATE_THRESHOLDS.minInLibraryCoverage) {
      blockingReasons.push(`in-library coverage=${inLibraryCoverage.point?.toFixed(4) ?? 'null'} < ${RELEASE_GATE_THRESHOLDS.minInLibraryCoverage}`);
    }
    if (oodRejectionRate.point === null || oodRejectionRate.point < RELEASE_GATE_THRESHOLDS.minOodRejectionRate) {
      blockingReasons.push(`OOD rejection=${oodRejectionRate.point?.toFixed(4) ?? 'null'} < ${RELEASE_GATE_THRESHOLDS.minOodRejectionRate}`);
    }
  }

  return {
    stratumKey,
    genuineFpr,
    mismatchTpr,
    inLibraryCoverage,
    oodRejectionRate,
    unindexedInterceptRate,
    failureBreakdown,
    costSummary,
    gateMode,
    releaseApproved: blockingReasons.length === 0,
    blockingReasons,
  };
}
