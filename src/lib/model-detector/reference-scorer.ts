import {
  DUBIAS_PROTOCOL,
  evaluateModelTraceBalancedGate,
  MODELTRACE_PROTOCOL,
  type EngineCandidate,
  type SingleEngineDecision,
} from './protocols';

/**
 * Compact binary reference profile format (AIPLANS_REF_BIN_V1):
 * - Header: 4B magic "APMD" + 2B uint16 version (1) + 2B uint16 vocabSize (355) + 4B uint32 modelCount
 * - Per model: 2B uint16 idByteLen + UTF-8 modelId + vocabSize * 4B float32 probabilities (little-endian)
 * Pure Uint8Array/DataView implementation works identically in browser and Node.js.
 */
const MAGIC_BYTES = [0x41, 0x50, 0x4d, 0x44] as const; // "APMD"
const FORMAT_VERSION = 1;
export const REFERENCE_VOCAB_SIZE = DUBIAS_PROTOCOL.maxInt - DUBIAS_PROTOCOL.minInt + 1; // 355
export const MIN_VALID_INTEGERS_PER_ROUND = Math.max(
  DUBIAS_PROTOCOL.minAcceptedNumbers,
  Math.ceil(DUBIAS_PROTOCOL.requestedCount * DUBIAS_PROTOCOL.minCoverageRatio),
); // 165

function countValidIntegersInRound(seq: readonly number[]): number {
  let count = 0;
  for (const val of seq) {
    if (Number.isInteger(val) && val >= DUBIAS_PROTOCOL.minInt && val <= DUBIAS_PROTOCOL.maxInt) {
      count += 1;
    }
  }
  return count;
}

function filterQualifiedRounds(sequences: readonly (readonly number[])[]): (readonly number[])[] {
  return sequences.filter((seq) => countValidIntegersInRound(seq) >= MIN_VALID_INTEGERS_PER_ROUND);
}

export type ReferenceModelProfile = {
  modelId: string;
  /** Probability distribution over integers [1..355], summing to 1. */
  distribution: Float32Array;
};

export type DubiasScoringThresholds = {
  minTop1Prob: number;
  minTop1ToTop2Ratio: number;
  maxTop1Jsd: number;
  temperature: number;
};

export const DEFAULT_DUBIAS_THRESHOLDS: Readonly<DubiasScoringThresholds> = Object.freeze({
  minTop1Prob: 0.55,
  minTop1ToTop2Ratio: 1.8,
  maxTop1Jsd: 0.18,
  temperature: 0.04,
});

const EPS = 1e-9;

function normalizeDistribution(raw: ArrayLike<number>, label: string): Float32Array {
  if (raw.length !== REFERENCE_VOCAB_SIZE) {
    throw new RangeError(`${label}: expected ${REFERENCE_VOCAB_SIZE} bins, got ${raw.length}`);
  }
  const out = new Float32Array(REFERENCE_VOCAB_SIZE);
  let sum = 0;
  for (let i = 0; i < REFERENCE_VOCAB_SIZE; i++) {
    const v = raw[i];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
      throw new RangeError(`${label}: bin[${i}] must be finite nonnegative`);
    }
    sum += v;
  }
  if (sum <= 0) {
    throw new RangeError(`${label}: distribution sum must be positive`);
  }
  for (let i = 0; i < REFERENCE_VOCAB_SIZE; i++) {
    out[i] = raw[i] / sum;
  }
  return out;
}

export function encodeReferenceProfilesBin(profiles: readonly ReferenceModelProfile[]): Uint8Array {
  if (profiles.length === 0) {
    throw new RangeError('profiles must be non-empty');
  }
  const encoder = new TextEncoder();
  const seen = new Set<string>();
  const encodedModels = profiles.map((p, idx) => {
    const id = p.modelId.trim();
    if (!id) throw new TypeError(`profiles[${idx}].modelId must be non-empty`);
    const key = id.toLowerCase();
    if (seen.has(key)) throw new RangeError(`duplicate modelId "${id}"`);
    seen.add(key);
    const idBytes = encoder.encode(id);
    if (idBytes.byteLength > 0xffff) throw new RangeError(`modelId too long: ${id}`);
    const dist = normalizeDistribution(p.distribution, `profiles[${idx}]`);
    return { idBytes, dist };
  });

  const headerSize = 12;
  const bodySize = encodedModels.reduce((acc, m) => acc + 2 + m.idBytes.byteLength + REFERENCE_VOCAB_SIZE * 4, 0);
  const buf = new ArrayBuffer(headerSize + bodySize);
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);

  bytes.set(MAGIC_BYTES, 0);
  view.setUint16(4, FORMAT_VERSION, true);
  view.setUint16(6, REFERENCE_VOCAB_SIZE, true);
  view.setUint32(8, encodedModels.length, true);

  let offset = headerSize;
  for (const m of encodedModels) {
    view.setUint16(offset, m.idBytes.byteLength, true);
    offset += 2;
    bytes.set(m.idBytes, offset);
    offset += m.idBytes.byteLength;
    for (let i = 0; i < REFERENCE_VOCAB_SIZE; i++) {
      view.setFloat32(offset, m.dist[i], true);
      offset += 4;
    }
  }
  return bytes;
}

export function decodeReferenceProfilesBin(bytes: Uint8Array): ReferenceModelProfile[] {
  if (bytes.byteLength < 12) {
    throw new RangeError('reference bin too short');
  }
  for (let i = 0; i < 4; i++) {
    if (bytes[i] !== MAGIC_BYTES[i]) {
      throw new RangeError('invalid reference bin magic header');
    }
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint16(4, true);
  if (version !== FORMAT_VERSION) {
    throw new RangeError(`unsupported reference bin version ${version}`);
  }
  const vocabSize = view.getUint16(6, true);
  if (vocabSize !== REFERENCE_VOCAB_SIZE) {
    throw new RangeError(`unexpected vocabSize ${vocabSize} (expected ${REFERENCE_VOCAB_SIZE})`);
  }
  const modelCount = view.getUint32(8, true);
  if (modelCount === 0) {
    throw new RangeError('reference bin contains 0 models');
  }

  const decoder = new TextDecoder('utf-8', { fatal: true });
  const profiles: ReferenceModelProfile[] = [];
  const seen = new Set<string>();
  let offset = 12;

  for (let m = 0; m < modelCount; m++) {
    if (offset + 2 > bytes.byteLength) throw new RangeError('truncated reference bin (id length)');
    const idLen = view.getUint16(offset, true);
    offset += 2;
    if (idLen === 0 || offset + idLen + vocabSize * 4 > bytes.byteLength) {
      throw new RangeError('truncated reference bin (model entry)');
    }
    const modelId = decoder.decode(bytes.subarray(offset, offset + idLen)).trim();
    offset += idLen;
    if (!modelId) throw new RangeError(`empty modelId at index ${m}`);
    const key = modelId.toLowerCase();
    if (seen.has(key)) throw new RangeError(`duplicate modelId "${modelId}" in bin`);
    seen.add(key);

    const rawDist = new Float32Array(vocabSize);
    for (let i = 0; i < vocabSize; i++) {
      rawDist[i] = view.getFloat32(offset, true);
      offset += 4;
    }
    profiles.push({
      modelId,
      distribution: normalizeDistribution(rawDist, `bin[${modelId}]`),
    });
  }

  if (offset !== bytes.byteLength) {
    throw new RangeError(`trailing bytes in reference bin (${bytes.byteLength - offset} extra)`);
  }
  return profiles;
}

function buildEmpiricalHistogram(sequences: readonly (readonly number[])[]): { counts: Uint32Array; total: number } {
  const counts = new Uint32Array(REFERENCE_VOCAB_SIZE);
  let total = 0;
  for (const seq of sequences) {
    for (const val of seq) {
      if (Number.isInteger(val) && val >= DUBIAS_PROTOCOL.minInt && val <= DUBIAS_PROTOCOL.maxInt) {
        counts[val - DUBIAS_PROTOCOL.minInt] += 1;
        total += 1;
      }
    }
  }
  return { counts, total };
}

/** Symmetric Jensen-Shannon divergence (natural log, bounded in [0, ln 2]). */
function jensenShannonDivergence(p: Float32Array, q: Float32Array): number {
  let klPM = 0;
  let klQM = 0;
  for (let i = 0; i < REFERENCE_VOCAB_SIZE; i++) {
    const pi = p[i];
    const qi = q[i];
    const mi = 0.5 * (pi + qi);
    if (mi <= 0) continue;
    if (pi > 0) klPM += pi * Math.log(pi / mi);
    if (qi > 0) klQM += qi * Math.log(qi / mi);
  }
  return Math.max(0, 0.5 * (klPM + klQM));
}

/**
 * Engine 1 (Dubias-style): compares empirical integer distribution across valid rounds
 * against reference profiles using Jensen-Shannon divergence + temperature-scaled posterior.
 */
export function scoreDubiasEngine(
  validSequences: readonly (readonly number[])[],
  profiles: readonly ReferenceModelProfile[],
  thresholds: DubiasScoringThresholds = DEFAULT_DUBIAS_THRESHOLDS,
): SingleEngineDecision {
  const qualifiedSequences = filterQualifiedRounds(validSequences);
  const validRoundCount = qualifiedSequences.length;
  if (validRoundCount < DUBIAS_PROTOCOL.requiredValidRounds) {
    return {
      engine: 'dubias',
      status: 'insufficient_replies',
      validRoundCount,
      topCandidates: [],
      attributedModel: null,
      reason: `requires ${DUBIAS_PROTOCOL.requiredValidRounds} valid rounds with >=${MIN_VALID_INTEGERS_PER_ROUND} integers each (got ${validRoundCount})`,
    };
  }
  if (profiles.length === 0) {
    return {
      engine: 'dubias',
      status: 'abstained',
      validRoundCount,
      topCandidates: [],
      attributedModel: null,
      reason: 'empty reference profile set',
    };
  }

  const { counts, total } = buildEmpiricalHistogram(qualifiedSequences);
  if (total === 0) {
    return {
      engine: 'dubias',
      status: 'insufficient_replies',
      validRoundCount: 0,
      topCandidates: [],
      attributedModel: null,
      reason: 'no valid integers parsed',
    };
  }

  const empirical = new Float32Array(REFERENCE_VOCAB_SIZE);
  for (let i = 0; i < REFERENCE_VOCAB_SIZE; i++) {
    empirical[i] = counts[i] / total;
  }

  const scored = profiles.map((profile) => ({
    modelId: profile.modelId,
    jsd: jensenShannonDivergence(empirical, profile.distribution),
  }));

  // Softmax over negative JSD / temperature
  const minJsd = Math.min(...scored.map((s) => s.jsd));
  const weights = scored.map((s) => Math.exp(-(s.jsd - minJsd) / thresholds.temperature));
  const weightSum = weights.reduce((a, b) => a + b, 0);

  const ranked = scored
    .map((s, idx) => ({
      modelId: s.modelId,
      jsd: s.jsd,
      probability: weightSum > 0 ? weights[idx] / weightSum : 0,
    }))
    .sort((a, b) => (b.probability - a.probability) || a.modelId.localeCompare(b.modelId));

  const topCandidates: EngineCandidate[] = ranked.slice(0, 5).map((r) => ({
    modelId: r.modelId,
    probability: r.probability,
  }));

  const top1 = ranked[0];
  const top2 = ranked[1];
  const ratioTop2 = top2 && top2.probability > 0 ? top1.probability / top2.probability : Infinity;

  if (
    top1.jsd > thresholds.maxTop1Jsd
    || top1.probability < thresholds.minTop1Prob
    || ratioTop2 < thresholds.minTop1ToTop2Ratio
  ) {
    return {
      engine: 'dubias',
      status: 'abstained',
      validRoundCount,
      topCandidates,
      attributedModel: null,
      reason: `abstained (jsd=${top1.jsd.toFixed(4)}, top1=${top1.probability.toFixed(3)}, ratio=${ratioTop2.toFixed(2)})`,
    };
  }

  return {
    engine: 'dubias',
    status: 'attributed',
    validRoundCount,
    topCandidates,
    attributedModel: top1.modelId,
    reason: `attributed (jsd=${top1.jsd.toFixed(4)}, top1=${top1.probability.toFixed(3)})`,
  };
}

/**
 * Engine 2 (ModelTrace-style): independent Dirichlet-smoothed multinomial log-likelihood
 * competing against an explicit uniform OOD `unknown` hypothesis, gated by the frozen
 * `evaluateModelTraceBalancedGate` abstention thresholds.
 */
export function scoreModelTraceEngine(
  validSequences: readonly (readonly number[])[],
  profiles: readonly ReferenceModelProfile[],
  smoothingAlpha = 0.02,
): SingleEngineDecision {
  const qualifiedSequences = filterQualifiedRounds(validSequences);
  const validRoundCount = qualifiedSequences.length;
  if (validRoundCount < MODELTRACE_PROTOCOL.requiredValidRounds) {
    return evaluateModelTraceBalancedGate({
      validRoundCount,
      candidates: [],
      unknownProbability: 1,
    });
  }
  if (profiles.length === 0) {
    return evaluateModelTraceBalancedGate({
      validRoundCount,
      candidates: [],
      unknownProbability: 1,
    });
  }

  const { counts, total } = buildEmpiricalHistogram(qualifiedSequences);
  if (total === 0) {
    return evaluateModelTraceBalancedGate({
      validRoundCount: 0,
      candidates: [],
      unknownProbability: 1,
    });
  }

  // Compute mean per-token log-likelihood (scaled by effective sample weight) so probabilities
  // remain well-calibrated against the uniform OOD unknown hypothesis.
  const effectiveWeight = Math.min(total, 120);
  const uniformProb = 1 / REFERENCE_VOCAB_SIZE;
  const unknownMeanLogLik = Math.log(uniformProb);

  const rawLogScores = profiles.map((profile) => {
    let meanLogLik = 0;
    const denom = 1 + smoothingAlpha;
    const smoothTerm = smoothingAlpha * uniformProb;
    for (let i = 0; i < REFERENCE_VOCAB_SIZE; i++) {
      if (counts[i] === 0) continue;
      const prob = Math.max(EPS, (profile.distribution[i] + smoothTerm) / denom);
      meanLogLik += (counts[i] / total) * Math.log(prob);
    }
    return { modelId: profile.modelId, logScore: meanLogLik * effectiveWeight };
  });

  // Explicit OOD unknown score slightly penalized/calibrated against uniform baseline
  const unknownLogScore = unknownMeanLogLik * effectiveWeight;
  const maxLog = Math.max(unknownLogScore, ...rawLogScores.map((r) => r.logScore));

  const expModels = rawLogScores.map((r) => ({
    modelId: r.modelId,
    weight: Math.exp(r.logScore - maxLog),
  }));
  const expUnknown = Math.exp(unknownLogScore - maxLog);
  const sumExp = expUnknown + expModels.reduce((acc, m) => acc + m.weight, 0);

  const candidates: EngineCandidate[] = expModels.map((m) => ({
    modelId: m.modelId,
    probability: sumExp > 0 ? m.weight / sumExp : 0,
  }));
  const unknownProbability = sumExp > 0 ? expUnknown / sumExp : 1;

  return evaluateModelTraceBalancedGate({
    validRoundCount,
    candidates,
    unknownProbability,
  });
}

/**
 * Factory producing a real dual-engine scorer backed by verified reference profiles.
 * Safe for both blind evaluation CLI and future browser-side lazy scoring.
 */
export function createDualEngineReferenceScorer(profiles: readonly ReferenceModelProfile[]) {
  const indexedModels = new Set(profiles.map((p) => p.modelId));
  return (input: { validIntegerSequences: number[][] }) => ({
    indexedModels,
    dubias: scoreDubiasEngine(input.validIntegerSequences, profiles),
    modeltrace: scoreModelTraceEngine(input.validIntegerSequences, profiles),
  });
}
