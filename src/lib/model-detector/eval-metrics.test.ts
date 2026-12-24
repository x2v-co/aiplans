import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { evaluateStratumGate, isLegalOutcomeCombination, validateEvalSampleRecord, wilsonInterval, type EvalCohort, type EvalSampleRecord } from './eval-metrics';
import type { CombinedIdentityVerdict } from './protocols';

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
  assert.throws(() => evaluateStratumGate('s', contradictory, 'production_release'), /illegal combination/);

  // Codex R2 P1: null verdict with failureKind="none" or "model_abstention" MUST be rejected in both function & CLI
  const nullNone = [mk('g-null', 'in_library_genuine', null, 'none')];
  assert.throws(() => evaluateStratumGate('s', nullNone, 'production_release'), /illegal combination/);
  const nullAbstain = [mk('g-null-abs', 'in_library_genuine', null, 'model_abstention')];
  assert.throws(() => evaluateStratumGate('s', nullAbstain, 'production_release'), /illegal combination/);

  // Codex R3 P1: model_abstention + mismatch MUST be rejected
  const abstentionMismatch = [mk('m-abs', 'in_library_mismatch', 'mismatch', 'model_abstention')];
  assert.throws(() => evaluateStratumGate('s', abstentionMismatch, 'production_release'), /illegal combination/);

  // CLI JSONL regression check for { verdict: null, failureKind: "none" }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aiplans-eval-cli-'));
  try {
    const jsonlPath = path.join(tmpDir, 'bad.jsonl');
    fs.writeFileSync(jsonlPath, `${JSON.stringify(nullNone[0])}\n`);
    assert.throws(
      () => execFileSync('npx', ['tsx', 'scripts/model-detector-eval.ts', '--input', jsonlPath, '--mode', 'production_release'], {
        cwd: process.cwd(),
        stdio: 'pipe',
      }),
      /illegal combination/,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Codex R3 P1: exhaustive 4x4x5=80 table-driven test for (cohort, failureKind, verdict) whitelist', () => {
  const cohorts: EvalCohort[] = [
    'in_library_genuine',
    'in_library_mismatch',
    'claimed_indexed_actual_ood',
    'claimed_unindexed',
  ];
  const failureKinds: EvalSampleRecord['failureKind'][] = [
    'none',
    'model_abstention',
    'network_error',
    'invalid_reply',
  ];
  const verdicts: (CombinedIdentityVerdict | null)[] = [
    null,
    'match',
    'mismatch',
    'inconclusive',
    'unindexed_model',
  ];

  const base = {
    sampleId: 'tbl-1',
    stratum: { model: 'm', protocol: 'p', client: 'c' },
    tokensUsed: { input: 10, output: 10 },
    estimatedCostUsd: 0.001,
  };

  // Independent hardcoded set of all 21 legal (cohort|failureKind|verdict) tuples (eliminates tautological self-testing).
  const expectedLegalSet = new Set<string>([
    'in_library_genuine|network_error|null',
    'in_library_mismatch|network_error|null',
    'claimed_indexed_actual_ood|network_error|null',
    'claimed_unindexed|network_error|null',
    'in_library_genuine|invalid_reply|null',
    'in_library_mismatch|invalid_reply|null',
    'claimed_indexed_actual_ood|invalid_reply|null',
    'claimed_unindexed|invalid_reply|null',
    'in_library_genuine|model_abstention|inconclusive',
    'in_library_mismatch|model_abstention|inconclusive',
    'claimed_indexed_actual_ood|model_abstention|inconclusive',
    'in_library_genuine|none|match',
    'in_library_genuine|none|mismatch',
    'in_library_genuine|none|inconclusive',
    'in_library_mismatch|none|match',
    'in_library_mismatch|none|mismatch',
    'in_library_mismatch|none|inconclusive',
    'claimed_indexed_actual_ood|none|match',
    'claimed_indexed_actual_ood|none|mismatch',
    'claimed_indexed_actual_ood|none|inconclusive',
    'claimed_unindexed|none|unindexed_model',
  ]);

  let tested = 0;
  let legalCount = 0;
  for (const cohort of cohorts) {
    for (const failureKind of failureKinds) {
      for (const verdict of verdicts) {
        tested += 1;
        const key = `${cohort}|${failureKind}|${verdict === null ? 'null' : verdict}`;
        const expectedLegal = expectedLegalSet.has(key);
        assert.equal(isLegalOutcomeCombination(cohort, failureKind, verdict), expectedLegal, `mismatch for ${key}`);
        const rec = { ...base, cohort, failureKind, verdict };
        if (expectedLegal) {
          legalCount += 1;
          assert.doesNotThrow(() => validateEvalSampleRecord(rec));
        } else {
          assert.throws(() => validateEvalSampleRecord(rec), /illegal combination/);
        }
      }
    }
  }
  assert.equal(tested, 80);
  assert.equal(legalCount, 21);
});
