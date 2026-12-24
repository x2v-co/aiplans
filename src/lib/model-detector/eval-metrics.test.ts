import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateStratumGate, wilsonInterval, type EvalSampleRecord } from './eval-metrics';

test('Wilson 95% interval reproduces Codex R3 zero-FP sample size table (n=20, 188, 189)', () => {
  const w20 = wilsonInterval(0, 20);
  assert.ok(Math.abs(w20.high! - 0.1611) < 0.0005, `expected ~0.1611, got ${w20.high}`);

  const w188 = wilsonInterval(0, 188);
  assert.ok(w188.high! > 0.02, `expected > 0.02 at n=188, got ${w188.high}`);

  const w189 = wilsonInterval(0, 189);
  assert.ok(w189.high! <= 0.02, `expected <= 0.02 at n=189, got ${w189.high}`);
});

test('evaluateStratumGate separates denominators so in-library coverage never conflicts with OOD rejection', () => {
  const stratum = { model: 'claude-opus-5.5', protocol: 'anthropic', client: 'direct' };
  const make = (
    idx: number,
    cohort: EvalSampleRecord['cohort'],
    verdict: EvalSampleRecord['verdict'],
  ): EvalSampleRecord => ({
    sampleId: `${cohort}-${idx}`,
    stratum,
    cohort,
    verdict,
    failureKind: verdict === 'inconclusive' ? 'model_abstention' : 'none',
    tokensUsed: { input: 200, output: 1200 },
    estimatedCostUsd: 0.02,
  });

  // 189 genuine (0 FP, 185 match, 4 inconclusive) + 20 mismatch (18 mismatch, 2 inconclusive)
  // + 20 OOD (19 inconclusive, 1 match) + 5 unindexed (5 unindexed_model)
  const records: EvalSampleRecord[] = [
    ...Array.from({ length: 185 }, (_, i) => make(i, 'in_library_genuine', 'match')),
    ...Array.from({ length: 4 }, (_, i) => make(200 + i, 'in_library_genuine', 'inconclusive')),
    ...Array.from({ length: 18 }, (_, i) => make(i, 'in_library_mismatch', 'mismatch')),
    ...Array.from({ length: 2 }, (_, i) => make(100 + i, 'in_library_mismatch', 'inconclusive')),
    ...Array.from({ length: 19 }, (_, i) => make(i, 'claimed_indexed_actual_ood', 'inconclusive')),
    make(99, 'claimed_indexed_actual_ood', 'match'),
    ...Array.from({ length: 5 }, (_, i) => make(i, 'claimed_unindexed', 'unindexed_model')),
  ];

  const prod = evaluateStratumGate('claude-opus-5.5|anthropic|direct', records, 'production_release');
  assert.equal(prod.releaseApproved, true);
  assert.equal(prod.genuineFpr.total, 189);
  assert.equal(prod.mismatchTpr.total, 20);
  assert.equal(prod.inLibraryCoverage.total, 209); // only genuine + mismatch, NOT OOD!
  assert.equal(prod.oodRejectionRate.total, 20);
  assert.equal(prod.unindexedInterceptRate.point, 1);

  // Pilot mode is always observation-only (releaseApproved === false)
  const pilot = evaluateStratumGate('claude-opus-5.5|anthropic|direct', records.slice(0, 20), 'pilot');
  assert.equal(pilot.releaseApproved, false);
});
