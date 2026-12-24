import { stripThinkTags } from './csp-probe';

/**
 * Upstream protocol constants (pinned to MIT commits in public/model-detector/NOTICE.txt):
 * - Ikaleio/dubias @ 567fb2bf8c381a30f5871a7311babc1530cb7492
 * - xqy2006/ModelTrace @ 9dfc8ae9e6a162b5a7f27e088bf7db7e2ecca6ab
 */
export const DUBIAS_PROTOCOL = Object.freeze({
  upstreamRepo: 'Ikaleio/dubias',
  pinnedCommit: '567fb2bf8c381a30f5871a7311babc1530cb7492',
  requestedCount: 300,
  minInt: 1,
  maxInt: 355,
  minAcceptedNumbers: 80,
  minCoverageRatio: 0.55, // >= 55% of requestedCount => 165 for 300
  requiredValidRounds: 3,
});

export const MODELTRACE_PROTOCOL = Object.freeze({
  upstreamRepo: 'xqy2006/ModelTrace',
  pinnedCommit: '9dfc8ae9e6a162b5a7f27e088bf7db7e2ecca6ab',
  requiredValidRounds: 3,
  /** Default balanced rejection thresholds documented in ModelTrace README. */
  minTop1Prob: 0.46,
  minTop1ToTop2Ratio: 1.65,
  minTop1ToUnknownRatio: 1.40,
});

export type EngineCandidate = {
  modelId: string;
  probability: number;
};

export type SingleEngineDecision = {
  engine: 'dubias' | 'modeltrace';
  status: 'attributed' | 'abstained' | 'insufficient_replies';
  validRoundCount: number;
  topCandidates: EngineCandidate[];
  unknownProbability?: number;
  attributedModel: string | null;
  reason: string;
};

export type CombinedIdentityVerdict =
  | 'unindexed_model'
  | 'match'
  | 'mismatch'
  | 'inconclusive';

export type DualEngineReport = {
  claimedModel: string;
  claimedModelIndexed: boolean;
  verdict: CombinedIdentityVerdict;
  dubias: SingleEngineDecision;
  modeltrace: SingleEngineDecision;
  closestReferenceModel: string | null;
  reason: string;
};

/**
 * Parses standalone integers within [minInt, maxInt] after stripping reasoning tags.
 * Rejects decimals (e.g. "1.2" is NOT split into 1 and 2) and scientific notation tokens.
 */
export function parseIntegerSequence(rawText: string, minInt = DUBIAS_PROTOCOL.minInt, maxInt = DUBIAS_PROTOCOL.maxInt): number[] {
  const cleaned = stripThinkTags(rawText);
  // Split on whitespace or list delimiters (comma, semicolon, brackets, quotes, Chinese comma)
  // while keeping decimal points intact inside tokens so "1.2" stays one token and is rejected.
  const tokens = cleaned.split(/[\s,，、;；[\]()（）"'`]+/).filter(Boolean);
  const nums: number[] = [];
  for (const rawToken of tokens) {
    // Strip bullet/trailing punctuation without touching numeric sign ("-5" stays negative and out-of-range).
    const token = rawToken.replace(/^[#*•]+(?=\d)|[:：。！？!?]+$/g, '');
    if (!/^[+-]?\d+$/.test(token)) continue;
    const n = Number(token);
    if (Number.isInteger(n) && n >= minInt && n <= maxInt) {
      nums.push(n);
    }
  }
  return nums;
}

/** Checks whether a single Dubias reply satisfies upstream acceptance criteria. */
export function isValidDubiasReply(rawText: string, requestedCount = DUBIAS_PROTOCOL.requestedCount): {
  accepted: boolean;
  count: number;
  minRequired: number;
} {
  const nums = parseIntegerSequence(rawText, DUBIAS_PROTOCOL.minInt, DUBIAS_PROTOCOL.maxInt);
  const minRequired = Math.max(DUBIAS_PROTOCOL.minAcceptedNumbers, Math.ceil(requestedCount * DUBIAS_PROTOCOL.minCoverageRatio));
  return { accepted: nums.length >= minRequired, count: nums.length, minRequired };
}

/** Evaluates ModelTrace balanced-tier abstention rules on ranked probabilities. */
export function evaluateModelTraceBalancedGate(params: {
  validRoundCount: number;
  candidates: EngineCandidate[];
  unknownProbability: number;
}): SingleEngineDecision {
  const { validRoundCount, candidates, unknownProbability } = params;
  const sorted = [...candidates].sort((a, b) => b.probability - a.probability);

  if (validRoundCount < MODELTRACE_PROTOCOL.requiredValidRounds) {
    return {
      engine: 'modeltrace',
      status: 'insufficient_replies',
      validRoundCount,
      topCandidates: sorted.slice(0, 5),
      unknownProbability,
      attributedModel: null,
      reason: `requires ${MODELTRACE_PROTOCOL.requiredValidRounds} valid rounds (got ${validRoundCount})`,
    };
  }

  const top1 = sorted[0];
  const top2 = sorted[1];
  if (!top1) {
    return {
      engine: 'modeltrace',
      status: 'abstained',
      validRoundCount,
      topCandidates: [],
      unknownProbability,
      attributedModel: null,
      reason: 'no candidates',
    };
  }

  const top1Ok = top1.probability >= MODELTRACE_PROTOCOL.minTop1Prob;
  const ratioTop2 = top2 && top2.probability > 0 ? top1.probability / top2.probability : Infinity;
  const ratioUnknown = unknownProbability > 0 ? top1.probability / unknownProbability : Infinity;
  const top2Ok = ratioTop2 >= MODELTRACE_PROTOCOL.minTop1ToTop2Ratio;
  const unknownOk = ratioUnknown >= MODELTRACE_PROTOCOL.minTop1ToUnknownRatio;

  if (!top1Ok || !top2Ok || !unknownOk) {
    const failed: string[] = [];
    if (!top1Ok) failed.push(`top1=${top1.probability.toFixed(3)}<${MODELTRACE_PROTOCOL.minTop1Prob}`);
    if (!top2Ok) failed.push(`top1/top2=${ratioTop2.toFixed(2)}<${MODELTRACE_PROTOCOL.minTop1ToTop2Ratio}`);
    if (!unknownOk) failed.push(`top1/unknown=${ratioUnknown.toFixed(2)}<${MODELTRACE_PROTOCOL.minTop1ToUnknownRatio}`);
    return {
      engine: 'modeltrace',
      status: 'abstained',
      validRoundCount,
      topCandidates: sorted.slice(0, 5),
      unknownProbability,
      attributedModel: null,
      reason: `abstained (${failed.join(', ')})`,
    };
  }

  return {
    engine: 'modeltrace',
    status: 'attributed',
    validRoundCount,
    topCandidates: sorted.slice(0, 5),
    unknownProbability,
    attributedModel: top1.modelId,
    reason: 'passed balanced gate',
  };
}

/**
 * Combines independent Dubias and ModelTrace engine outputs under strict safety rules:
 * 1. If claimedModel is NOT in indexedModels -> always returns 'unindexed_model'
 *    (closest reference model is still shown for observation; NEVER outputs 'mismatch').
 * 2. Both engines are kept independent; if either abstains/insufficient or they disagree -> 'inconclusive'.
 * 3. Only when both agree on an attributed model is 'match' or 'mismatch' emitted.
 */
export function combineDualEngineDecisions(params: {
  claimedModel: string;
  indexedModels: ReadonlySet<string>;
  dubias: SingleEngineDecision;
  modeltrace: SingleEngineDecision;
  canonicalize?: (modelId: string) => string;
}): DualEngineReport {
  const norm = params.canonicalize ?? ((s: string) => s.trim().toLowerCase());
  const claimedNorm = norm(params.claimedModel);
  const indexedNorm = new Set(Array.from(params.indexedModels, norm));
  const claimedModelIndexed = indexedNorm.has(claimedNorm);

  const closestReferenceModel =
    params.dubias.topCandidates[0]?.modelId
    ?? params.modeltrace.topCandidates[0]?.modelId
    ?? null;

  if (!claimedModelIndexed) {
    return {
      claimedModel: params.claimedModel,
      claimedModelIndexed: false,
      verdict: 'unindexed_model',
      dubias: params.dubias,
      modeltrace: params.modeltrace,
      closestReferenceModel,
      reason: 'claimed model is not in reference manifest; fingerprint shown for reference only',
    };
  }

  if (params.dubias.status !== 'attributed' || params.modeltrace.status !== 'attributed') {
    return {
      claimedModel: params.claimedModel,
      claimedModelIndexed: true,
      verdict: 'inconclusive',
      dubias: params.dubias,
      modeltrace: params.modeltrace,
      closestReferenceModel,
      reason: 'at least one independent engine abstained or lacked valid rounds',
    };
  }

  const dModel = norm(params.dubias.attributedModel!);
  const mModel = norm(params.modeltrace.attributedModel!);
  if (dModel !== mModel) {
    return {
      claimedModel: params.claimedModel,
      claimedModelIndexed: true,
      verdict: 'inconclusive',
      dubias: params.dubias,
      modeltrace: params.modeltrace,
      closestReferenceModel,
      reason: `engine disagreement: dubias=${params.dubias.attributedModel} vs modeltrace=${params.modeltrace.attributedModel}`,
    };
  }

  return {
    claimedModel: params.claimedModel,
    claimedModelIndexed: true,
    verdict: dModel === claimedNorm ? 'match' : 'mismatch',
    dubias: params.dubias,
    modeltrace: params.modeltrace,
    closestReferenceModel: params.dubias.attributedModel,
    reason: dModel === claimedNorm ? 'both independent engines matched claimed model' : `both independent engines attributed ${params.dubias.attributedModel}`,
  };
}
