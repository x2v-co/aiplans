import type { CombinedIdentityVerdict } from './protocols';

/**
 * Pre-frozen release gate thresholds (Codex R2 + R3):
 * - Independent unit: 1 complete judgment (after dual-engine abstention rules).
 * - Separate denominators per cohort so in-library coverage (>=80%) never conflicts with OOD rejection (>=90%).
 */
export const RELEASE_GATE_THRESHOLDS = Object.freeze({
  pilotMinSamplesPerStratum: 20,
  minProductionGenuineCompleted: 189, // 0 FP Wilson 95% upper <= 0.02 requires n >= 189
  minProductionMismatchCompleted: 20,
  minProductionOodCompleted: 20,
  maxFprWilsonUpper: 0.02,            // <= 2%
  minTprPoint: 0.85,                  // >= 85%
  minInLibraryCoverage: 0.80,         // >= 80% on decidable in-library cohorts
  minOodRejectionRate: 0.90,          // >= 90% on claimed-indexed-but-actual-OOD cohort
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
  /** Null when token prices were not configured (never fabricated as $0). */
  estimatedCostUsd: number | null;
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
    costKnownSampleCount: number;
    meanInputTokens: number;
    meanOutputTokens: number;
    meanCostUsd: number | null;
  };
  gateMode: 'pilot' | 'production_release';
  releaseApproved: boolean;
  blockingReasons: string[];
};

const VALID_COHORTS = new Set<EvalCohort>([
  'in_library_genuine',
  'in_library_mismatch',
  'claimed_indexed_actual_ood',
  'claimed_unindexed',
]);
const VALID_VERDICTS = new Set<CombinedIdentityVerdict>(['unindexed_model', 'match', 'mismatch', 'inconclusive']);
const VALID_FAILURE_KINDS = new Set<EvalSampleRecord['failureKind']>(['none', 'network_error', 'invalid_reply', 'model_abstention']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Exhaustive whitelist of legal (cohort, failureKind, verdict) combinations.
 * Any combination outside this table is rejected at runtime (both library and CLI).
 */
export function isLegalOutcomeCombination(
  cohort: EvalCohort,
  failureKind: EvalSampleRecord['failureKind'],
  verdict: CombinedIdentityVerdict | null,
): boolean {
  if (failureKind === 'network_error' || failureKind === 'invalid_reply') {
    return verdict === null;
  }
  if (failureKind === 'model_abstention') {
    return cohort !== 'claimed_unindexed' && verdict === 'inconclusive';
  }
  // failureKind === 'none'
  if (verdict === null) return false;
  if (cohort === 'claimed_unindexed') {
    return verdict === 'unindexed_model';
  }
  return verdict === 'match' || verdict === 'mismatch' || verdict === 'inconclusive';
}

/**
 * Runtime structural & logical validator for EvalSampleRecord (used by CLI and gate).
 * Rejects malformed rows and any (cohort, failureKind, verdict) outside the whitelist.
 */
export function validateEvalSampleRecord(raw: unknown, label = 'record'): EvalSampleRecord {
  if (!isRecord(raw)) throw new TypeError(`${label}: expected JSON object`);
  if (typeof raw.sampleId !== 'string' || raw.sampleId.trim().length === 0) {
    throw new TypeError(`${label}.sampleId must be a non-empty string`);
  }
  if (!isRecord(raw.stratum)
    || typeof raw.stratum.model !== 'string' || !raw.stratum.model.trim()
    || typeof raw.stratum.protocol !== 'string' || !raw.stratum.protocol.trim()
    || typeof raw.stratum.client !== 'string' || !raw.stratum.client.trim()) {
    throw new TypeError(`${label}.stratum must have non-empty model, protocol, client`);
  }
  if (typeof raw.cohort !== 'string' || !VALID_COHORTS.has(raw.cohort as EvalCohort)) {
    throw new RangeError(`${label}.cohort invalid`);
  }
  const cohort = raw.cohort as EvalCohort;
  if (typeof raw.failureKind !== 'string' || !VALID_FAILURE_KINDS.has(raw.failureKind as EvalSampleRecord['failureKind'])) {
    throw new RangeError(`${label}.failureKind invalid`);
  }
  const failureKind = raw.failureKind as EvalSampleRecord['failureKind'];
  let verdict: CombinedIdentityVerdict | null = null;
  if (raw.verdict !== null) {
    if (typeof raw.verdict !== 'string' || !VALID_VERDICTS.has(raw.verdict as CombinedIdentityVerdict)) {
      throw new RangeError(`${label}.verdict invalid`);
    }
    verdict = raw.verdict as CombinedIdentityVerdict;
  }

  if (!isLegalOutcomeCombination(cohort, failureKind, verdict)) {
    throw new RangeError(
      `${label}: illegal combination cohort="${cohort}", failureKind="${failureKind}", verdict=${verdict === null ? 'null' : `"${verdict}"`}`,
    );
  }

  if (!isRecord(raw.tokensUsed)
    || typeof raw.tokensUsed.input !== 'number' || !Number.isFinite(raw.tokensUsed.input) || raw.tokensUsed.input < 0
    || typeof raw.tokensUsed.output !== 'number' || !Number.isFinite(raw.tokensUsed.output) || raw.tokensUsed.output < 0) {
    throw new RangeError(`${label}.tokensUsed must have finite nonnegative input and output`);
  }
  if (raw.estimatedCostUsd !== null && (typeof raw.estimatedCostUsd !== 'number' || !Number.isFinite(raw.estimatedCostUsd) || raw.estimatedCostUsd < 0)) {
    throw new RangeError(`${label}.estimatedCostUsd must be null or finite nonnegative`);
  }

  return {
    sampleId: raw.sampleId,
    stratum: {
      model: raw.stratum.model,
      protocol: raw.stratum.protocol,
      client: raw.stratum.client,
    },
    cohort,
    verdict,
    failureKind,
    tokensUsed: { input: raw.tokensUsed.input, output: raw.tokensUsed.output },
    estimatedCostUsd: raw.estimatedCostUsd,
  };
}

function isCompletedStatisticalUnit(r: EvalSampleRecord): boolean {
  return r.verdict !== null && r.failureKind !== 'network_error' && r.failureKind !== 'invalid_reply';
}

export function evaluateStratumGate(
  stratumKey: string,
  records: readonly EvalSampleRecord[],
  gateMode: 'pilot' | 'production_release' = 'production_release',
): StratumEvaluationSummary {
  // Validate every record and reject duplicate sampleIds within the stratum.
  const seenIds = new Set<string>();
  const validated: EvalSampleRecord[] = [];
  for (let i = 0; i < records.length; i++) {
    const rec = validateEvalSampleRecord(records[i], `${stratumKey}[${i}]`);
    if (seenIds.has(rec.sampleId)) {
      throw new RangeError(`${stratumKey}: duplicate sampleId "${rec.sampleId}"`);
    }
    seenIds.add(rec.sampleId);
    validated.push(rec);
  }

  // Only completed judgments (excluding transport network_error and invalid_reply) enter statistical denominators.
  const genuine = validated.filter((r) => r.cohort === 'in_library_genuine' && isCompletedStatisticalUnit(r));
  const mismatch = validated.filter((r) => r.cohort === 'in_library_mismatch' && isCompletedStatisticalUnit(r));
  const ood = validated.filter((r) => r.cohort === 'claimed_indexed_actual_ood' && isCompletedStatisticalUnit(r));
  const unindexed = validated.filter((r) => r.cohort === 'claimed_unindexed' && isCompletedStatisticalUnit(r));

  const genuineFp = genuine.filter((r) => r.verdict === 'mismatch').length;
  const mismatchTp = mismatch.filter((r) => r.verdict === 'mismatch').length;

  const inLibraryAll = [...genuine, ...mismatch];
  const inLibraryDecided = inLibraryAll.filter((r) => r.verdict === 'match' || r.verdict === 'mismatch').length;

  // For claimed_indexed_actual_ood, ONLY scorer abstention ('inconclusive') counts as successful OOD rejection.
  const oodRejected = ood.filter((r) => r.verdict === 'inconclusive').length;
  const unindexedIntercepted = unindexed.filter((r) => r.verdict === 'unindexed_model').length;

  const genuineFpr = wilsonInterval(genuineFp, genuine.length);
  const mismatchTpr = wilsonInterval(mismatchTp, mismatch.length);
  const inLibraryCoverage = wilsonInterval(inLibraryDecided, inLibraryAll.length);
  const oodRejectionRate = wilsonInterval(oodRejected, ood.length);
  const unindexedInterceptRate = wilsonInterval(unindexedIntercepted, unindexed.length);

  const failureBreakdown = {
    networkError: validated.filter((r) => r.failureKind === 'network_error').length,
    invalidReply: validated.filter((r) => r.failureKind === 'invalid_reply').length,
    modelAbstention: validated.filter((r) => r.failureKind === 'model_abstention').length,
  };

  const n = validated.length;
  const knownCosts = validated.filter((r): r is EvalSampleRecord & { estimatedCostUsd: number } => r.estimatedCostUsd !== null);
  const costSummary = {
    sampleCount: n,
    costKnownSampleCount: knownCosts.length,
    meanInputTokens: n > 0 ? validated.reduce((a, r) => a + r.tokensUsed.input, 0) / n : 0,
    meanOutputTokens: n > 0 ? validated.reduce((a, r) => a + r.tokensUsed.output, 0) / n : 0,
    meanCostUsd: knownCosts.length > 0 ? knownCosts.reduce((a, r) => a + r.estimatedCostUsd, 0) / knownCosts.length : null,
  };

  const blockingReasons: string[] = [];
  if (gateMode === 'pilot') {
    if (genuine.length < RELEASE_GATE_THRESHOLDS.pilotMinSamplesPerStratum) {
      blockingReasons.push(`pilot genuine completed n=${genuine.length} < ${RELEASE_GATE_THRESHOLDS.pilotMinSamplesPerStratum}`);
    }
    blockingReasons.push('pilot mode is observation-only; production identity release requires fixed full-scale gate');
  } else {
    if (genuine.length < RELEASE_GATE_THRESHOLDS.minProductionGenuineCompleted) {
      blockingReasons.push(`genuine completed n=${genuine.length} < ${RELEASE_GATE_THRESHOLDS.minProductionGenuineCompleted}`);
    }
    if (mismatch.length < RELEASE_GATE_THRESHOLDS.minProductionMismatchCompleted) {
      blockingReasons.push(`mismatch completed n=${mismatch.length} < ${RELEASE_GATE_THRESHOLDS.minProductionMismatchCompleted}`);
    }
    if (ood.length < RELEASE_GATE_THRESHOLDS.minProductionOodCompleted) {
      blockingReasons.push(`OOD completed n=${ood.length} < ${RELEASE_GATE_THRESHOLDS.minProductionOodCompleted}`);
    }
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
