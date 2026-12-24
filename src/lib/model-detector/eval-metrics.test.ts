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

test('Codex PR #528 P1-1 & P1-2: rejects duplicates, excludes network errors from FPR denominator, enforces per-cohort minimums, rejects contradictory unindexed_model', () => {
  const stratum = { model: 'claude-opus-5.5', protocol: 'anthropic', client: 'direct' };
  const mk = (
    sampleId: string,
    cohort: EvalSampleRecord['cohort'],
    verdict: EvalSampleRecord['verdict'],
    failureKind: EvalSampleRecord['failureKind'] = 'none',
  ): EvalSampleRecord => ({
    sampleId,
    stratum,
    cohort,
    verdict,
    failureKind,
    tokensUsed: { input: 200, output: 1200 },
    estimatedCostUsd: 0.02,
  });

  // P1-1a: duplicate sampleId MUST throw
  const dup = [mk('dup-1', 'in_library_genuine', 'match'), mk('dup-1', 'in_library_genuine', 'match')];
  assert.throws(() => evaluateStratumGate('s', dup, 'production_release'), /duplicate sampleId/);

  // P1-1b: 152 genuine matches + 37 network_error (total 189) -> completed denominator is 152, Wilson upper ~2.47% > 2% -> MUST NOT approve
  const diluted: EvalSampleRecord[] = [
    ...Array.from({ length: 152 }, (_, i) => mk(`g-${i}`, 'in_library_genuine', 'match', 'none')),
    ...Array.from({ length: 37 }, (_, i) => mk(`gn-${i}`, 'in_library_genuine', null, 'network_error')),
    ...Array.from({ length: 20 }, (_, i) => mk(`m-${i}`, 'in_library_mismatch', 'mismatch', 'none')),
    ...Array.from({ length: 20 }, (_, i) => mk(`o-${i}`, 'claimed_indexed_actual_ood', 'inconclusive', 'model_abstention')),
  ];
  const dilutedRes = evaluateStratumGate('s', diluted, 'production_release');
  assert.equal(dilutedRes.genuineFpr.total, 152);
  assert.equal(dilutedRes.failureBreakdown.networkError, 37);
  assert.equal(dilutedRes.releaseApproved, false);

  // P1-2a: 189 genuine + 1 mismatch + 1 OOD -> MUST NOT approve due to cohort minimums
  const tinyCohorts: EvalSampleRecord[] = [
    ...Array.from({ length: 189 }, (_, i) => mk(`g-${i}`, 'in_library_genuine', 'match', 'none')),
    mk('m-0', 'in_library_mismatch', 'mismatch', 'none'),
    mk('o-0', 'claimed_indexed_actual_ood', 'inconclusive', 'model_abstention'),
  ];
  const tinyRes = evaluateStratumGate('s', tinyCohorts, 'production_release');
  assert.equal(tinyRes.releaseApproved, false);
  assert.ok(tinyRes.blockingReasons.some((r) => r.includes('mismatch completed')));
  assert.ok(tinyRes.blockingReasons.some((r) => r.includes('OOD completed')));

  // P1-2b: contradictory unindexed_model on claimed_indexed_actual_ood MUST throw
  const contradictory = [mk('o-bad', 'claimed_indexed_actual_ood', 'unindexed_model', 'none')];
  assert.throws(() => evaluateStratumGate('s', contradictory, 'production_release'), /cannot have verdict "unindexed_model"/);
});
