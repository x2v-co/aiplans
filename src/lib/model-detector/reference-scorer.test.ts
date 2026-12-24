import assert from 'node:assert/strict';
import test from 'node:test';
import { combineDualEngineDecisions } from './protocols';
import {
  createDualEngineReferenceScorer,
  decodeReferenceProfilesBin,
  encodeReferenceProfilesBin,
  REFERENCE_VOCAB_SIZE,
  scoreDubiasEngine,
  scoreModelTraceEngine,
  type ReferenceModelProfile,
} from './reference-scorer';

function makePeakedDistribution(centerIdx: number, spread = 8): Float32Array {
  const arr = new Float32Array(REFERENCE_VOCAB_SIZE);
  let sum = 0;
  for (let i = 0; i < REFERENCE_VOCAB_SIZE; i++) {
    const d = Math.abs(i - centerIdx);
    const val = d <= spread ? Math.exp(-(d * d) / (2 * (spread / 2) * (spread / 2))) + 0.0002 : 0.0002;
    arr[i] = val;
    sum += val;
  }
  for (let i = 0; i < REFERENCE_VOCAB_SIZE; i++) arr[i] /= sum;
  return arr;
}

function sampleDeterministicFromDist(dist: Float32Array, count: number): number[] {
  // Deterministic stratified sampling matching the distribution
  const seq: number[] = [];
  const cdf = new Float64Array(REFERENCE_VOCAB_SIZE);
  let acc = 0;
  for (let i = 0; i < REFERENCE_VOCAB_SIZE; i++) {
    acc += dist[i];
    cdf[i] = acc;
  }
  for (let k = 0; k < count; k++) {
    const u = (k + 0.5) / count;
    let lo = 0;
    let hi = REFERENCE_VOCAB_SIZE - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < u) lo = mid + 1;
      else hi = mid;
    }
    seq.push(lo + 1);
  }
  return seq;
}

const PROFILES: ReferenceModelProfile[] = [
  { modelId: 'model-alpha', distribution: makePeakedDistribution(40, 8) },
  { modelId: 'model-beta', distribution: makePeakedDistribution(175, 8) },
  { modelId: 'model-gamma', distribution: makePeakedDistribution(310, 8) },
];

test('reference bin round-trips cleanly and rejects corrupted/truncated/duplicate binaries', () => {
  const bin = encodeReferenceProfilesBin(PROFILES);
  const decoded = decodeReferenceProfilesBin(bin);
  assert.equal(decoded.length, 3);
  assert.equal(decoded[0].modelId, 'model-alpha');
  assert.equal(decoded[1].modelId, 'model-beta');
  assert.ok(Math.abs(decoded[0].distribution[40] - PROFILES[0].distribution[40]) < 1e-5);

  // Bad magic
  const badMagic = new Uint8Array(bin);
  badMagic[0] = 0x00;
  assert.throws(() => decodeReferenceProfilesBin(badMagic), /magic/);

  // Truncated
  assert.throws(() => decodeReferenceProfilesBin(bin.subarray(0, bin.byteLength - 4)), /truncated/);

  // Trailing garbage
  const trailing = new Uint8Array(bin.byteLength + 2);
  trailing.set(bin, 0);
  assert.throws(() => decodeReferenceProfilesBin(trailing), /trailing/);

  // Duplicate modelId
  assert.throws(
    () => encodeReferenceProfilesBin([PROFILES[0], { ...PROFILES[0], modelId: 'MODEL-ALPHA' }]),
    /duplicate/,
  );
});

test('dual-engine reference scorer attributes genuine, catches mismatch, abstains on OOD, and blocks <3 rounds', () => {
  const scorer = createDualEngineReferenceScorer(PROFILES);

  // 1. Genuine model-alpha (3 valid rounds)
  const alphaSeq = sampleDeterministicFromDist(PROFILES[0].distribution, 300);
  const genuineScored = scorer({ validIntegerSequences: [alphaSeq, alphaSeq, alphaSeq] });
  assert.equal(genuineScored.dubias.status, 'attributed');
  assert.equal(genuineScored.dubias.attributedModel, 'model-alpha');
  assert.equal(genuineScored.modeltrace.status, 'attributed');
  assert.equal(genuineScored.modeltrace.attributedModel, 'model-alpha');

  const genuineCombined = combineDualEngineDecisions({
    claimedModel: 'model-alpha',
    ...genuineScored,
  });
  assert.equal(genuineCombined.verdict, 'match');

  // 2. Claimed model-alpha, actually model-beta -> mismatch
  const betaSeq = sampleDeterministicFromDist(PROFILES[1].distribution, 300);
  const mismatchScored = scorer({ validIntegerSequences: [betaSeq, betaSeq, betaSeq] });
  const mismatchCombined = combineDualEngineDecisions({
    claimedModel: 'model-alpha',
    ...mismatchScored,
  });
  assert.equal(mismatchCombined.verdict, 'mismatch');

  // 3. Out-of-library uniform distribution -> both engines abstain -> inconclusive
  const uniformSeq = Array.from({ length: 300 }, (_, i) => ((i * 7) % REFERENCE_VOCAB_SIZE) + 1);
  const oodScored = scorer({ validIntegerSequences: [uniformSeq, uniformSeq, uniformSeq] });
  assert.equal(oodScored.dubias.status, 'abstained');
  assert.equal(oodScored.modeltrace.status, 'abstained');
  const oodCombined = combineDualEngineDecisions({
    claimedModel: 'model-alpha',
    ...oodScored,
  });
  assert.equal(oodCombined.verdict, 'inconclusive');

  // 4. Only 2 valid rounds -> insufficient_replies in both engines
  assert.equal(scoreDubiasEngine([alphaSeq, alphaSeq], PROFILES).status, 'insufficient_replies');
  assert.equal(scoreModelTraceEngine([alphaSeq, alphaSeq], PROFILES).status, 'insufficient_replies');

  // 5. Codex PR #535 P1: 3 rounds with only 1 integer each (<165) -> insufficient_replies in both engines
  assert.equal(scoreDubiasEngine([[40], [40], [40]], PROFILES).status, 'insufficient_replies');
  assert.equal(scoreModelTraceEngine([[40], [40], [40]], PROFILES).status, 'insufficient_replies');
});
