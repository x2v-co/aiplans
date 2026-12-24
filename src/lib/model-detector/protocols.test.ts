import assert from 'node:assert/strict';
import test from 'node:test';
import {
  combineDualEngineDecisions,
  DUBIAS_PROTOCOL,
  evaluateModelTraceBalancedGate,
  isValidDubiasReply,
  parseIntegerSequence,
  type SingleEngineDecision,
} from './protocols';

test('Dubias reply parser strips <think> tags and enforces >=80 and >=55% coverage', () => {
  const seq200 = Array.from({ length: 200 }, (_, i) => (i % 355) + 1).join(', ');
  const res = isValidDubiasReply(`<think>1 2 3 4 5</think>\n${seq200}`, DUBIAS_PROTOCOL.requestedCount);
  assert.equal(res.accepted, true);
  assert.equal(res.count, 200);
  assert.equal(res.minRequired, 165);

  const seq100 = Array.from({ length: 100 }, (_, i) => i + 1).join(' ');
  const shortRes = isValidDubiasReply(seq100, 300);
  assert.equal(shortRes.accepted, false);

  // Out-of-range integers excluded
  assert.deepEqual(parseIntegerSequence('0, 1, 355, 356, -5, 42'), [1, 355, 42]);

  // Codex PR #528 P2: 83 decimals "1.2" MUST NOT be split into 166 integers
  const decimals = Array.from({ length: 83 }, () => '1.2').join(' ');
  const decRes = isValidDubiasReply(decimals, 300);
  assert.equal(decRes.count, 0);
  assert.equal(decRes.accepted, false);
});

test('ModelTrace balanced gate enforces 3 rounds, top1>=0.46, top1/top2>=1.65, top1/unknown>=1.40', () => {
  const pass = evaluateModelTraceBalancedGate({
    validRoundCount: 3,
    candidates: [
      { modelId: 'claude-opus-5.5', probability: 0.62 },
      { modelId: 'claude-sonnet-5.5', probability: 0.20 },
    ],
    unknownProbability: 0.18,
  });
  assert.equal(pass.status, 'attributed');
  assert.equal(pass.attributedModel, 'claude-opus-5.5');

  const tooFewRounds = evaluateModelTraceBalancedGate({
    validRoundCount: 2,
    candidates: [{ modelId: 'claude-opus-5.5', probability: 0.9 }],
    unknownProbability: 0.05,
  });
  assert.equal(tooFewRounds.status, 'insufficient_replies');

  const narrowMargin = evaluateModelTraceBalancedGate({
    validRoundCount: 3,
    candidates: [
      { modelId: 'gpt-6.2-astra', probability: 0.50 },
      { modelId: 'gpt-6.3-astra', probability: 0.35 },
    ],
    unknownProbability: 0.10,
  });
  assert.equal(narrowMargin.status, 'abstained');

  const highUnknown = evaluateModelTraceBalancedGate({
    validRoundCount: 3,
    candidates: [
      { modelId: 'gpt-6.2-astra', probability: 0.48 },
      { modelId: 'gpt-6.2-sol', probability: 0.10 },
    ],
    unknownProbability: 0.40,
  });
  assert.equal(highUnknown.status, 'abstained');
});

test('combineDualEngineDecisions intercepts unindexed claimed models and abstains on engine conflict', () => {
  const indexed = new Set(['claude-opus-5.5', 'gpt-6.3-astra']);
  const attrOpus: SingleEngineDecision = {
    engine: 'dubias',
    status: 'attributed',
    validRoundCount: 3,
    topCandidates: [{ modelId: 'claude-opus-5.5', probability: 0.85 }],
    attributedModel: 'claude-opus-5.5',
    reason: 'ok',
  };
  const attrOpusMt: SingleEngineDecision = { ...attrOpus, engine: 'modeltrace' };
  const attrGptMt: SingleEngineDecision = {
    engine: 'modeltrace',
    status: 'attributed',
    validRoundCount: 3,
    topCandidates: [{ modelId: 'gpt-6.3-astra', probability: 0.80 }],
    attributedModel: 'gpt-6.3-astra',
    reason: 'ok',
  };

  // Unindexed claimed model -> MUST return unindexed_model (never mismatch), still shows closest reference
  const unindexedRes = combineDualEngineDecisions({
    claimedModel: 'brand-new-model-2027',
    indexedModels: indexed,
    dubias: attrOpus,
    modeltrace: attrOpusMt,
  });
  assert.equal(unindexedRes.verdict, 'unindexed_model');
  assert.equal(unindexedRes.closestReferenceModel, 'claude-opus-5.5');

  // Engine disagreement -> inconclusive
  const conflict = combineDualEngineDecisions({
    claimedModel: 'claude-opus-5.5',
    indexedModels: indexed,
    dubias: attrOpus,
    modeltrace: attrGptMt,
  });
  assert.equal(conflict.verdict, 'inconclusive');

  // Both agree with claimed -> match
  const matched = combineDualEngineDecisions({
    claimedModel: 'claude-opus-5.5',
    indexedModels: indexed,
    dubias: attrOpus,
    modeltrace: attrOpusMt,
  });
  assert.equal(matched.verdict, 'match');

  // Both agree on different indexed model -> mismatch
  const mismatched = combineDualEngineDecisions({
    claimedModel: 'gpt-6.3-astra',
    indexedModels: indexed,
    dubias: attrOpus,
    modeltrace: attrOpusMt,
  });
  assert.equal(mismatched.verdict, 'mismatch');
});
