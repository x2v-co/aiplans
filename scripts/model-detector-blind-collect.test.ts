import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  collectAndScoreTargets,
  collectRawSequences,
  scoreRawSequencesFileWithLocalManifest,
  validateBlindCollectConfig,
  type BlindCollectTarget,
  type DualEngineScorerFn,
} from './model-detector-blind-collect';
import { generateCsp7Probe, verifyCsp7Response } from '../src/lib/model-detector/csp-probe';
import { evaluateStratumGate, type EvalSampleRecord } from '../src/lib/model-detector/eval-metrics';
import { sha256Hex } from '../src/lib/model-detector/reference-loader';
import {
  encodeReferenceProfilesBin,
  REFERENCE_VOCAB_SIZE,
  type ReferenceModelProfile,
} from '../src/lib/model-detector/reference-scorer';

test('Codex PR #532 P2-1 & R2 P2: --dry-run rejects [{}] and trims targetId before deduplicating', () => {
  assert.throws(() => validateBlindCollectConfig([{}]), TypeError);

  const base = {
    protocol: 'openai_responses',
    endpoint: 'https://api.example.com/v1',
    apiKeyEnv: 'TEST_KEY',
    claimedModel: 'gpt-6.3-astra',
    cohort: 'in_library_genuine',
    stratumClient: 'direct',
    roundsPerSample: 3,
    samples: 1,
  };
  // Trimmed duplicate targetId MUST be rejected immediately
  assert.throws(
    () => validateBlindCollectConfig([{ ...base, targetId: 'dup' }, { ...base, targetId: ' dup ' }]),
    /duplicated/,
  );

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aiplans-blind-dry-'));
  try {
    const badCfg = path.join(tmp, 'bad.json');
    fs.writeFileSync(badCfg, '[{}]');
    assert.throws(
      () => execFileSync('npx', ['tsx', 'scripts/model-detector-blind-collect.ts', '--config', badCfg, '--dry-run'], {
        cwd: process.cwd(),
        stdio: 'pipe',
      }),
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Codex PR #532 R2 P1 & P2: requires explicit scorer, records null cost when unpriced, and passes E2E into model-detector-eval.ts', async () => {
  const seq300 = Array.from({ length: 300 }, (_, i) => (i % 355) + 1).join(', ');
  const mockResponsesFetch = (async () => new Response(
    JSON.stringify({ status: 'completed', output_text: seq300 }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  )) as typeof fetch;

  // Intentionally omit token prices -> estimatedCostUsd MUST be null (never 0)
  const targets: BlindCollectTarget[] = validateBlindCollectConfig([
    {
      targetId: 't-genuine',
      protocol: 'openai_responses',
      endpoint: 'https://api.example.com/v1',
      apiKeyEnv: 'TEST_KEY',
      claimedModel: 'gpt-6.3-astra',
      cohort: 'in_library_genuine',
      stratumClient: 'direct',
      roundsPerSample: 3,
      samples: 2,
    },
  ]);

  const explicitScorer: DualEngineScorerFn = ({ claimedModel, validRounds }) => ({
    indexedModels: new Set([claimedModel]),
    dubias: {
      engine: 'dubias',
      status: 'attributed',
      validRoundCount: validRounds,
      topCandidates: [{ modelId: claimedModel, probability: 0.9 }],
      attributedModel: claimedModel,
      reason: 'mock matched',
    },
    modeltrace: {
      engine: 'modeltrace',
      status: 'attributed',
      validRoundCount: validRounds,
      topCandidates: [{ modelId: claimedModel, probability: 0.88 }],
      attributedModel: claimedModel,
      reason: 'mock matched',
    },
  });

  const { evalRecords, rawSequences } = await collectAndScoreTargets({
    targets,
    env: { TEST_KEY: 'sk-synthetic' },
    fetcher: mockResponsesFetch,
    scorer: explicitScorer,
  });

  assert.equal(evalRecords.length, 2);
  assert.equal(evalRecords[0].verdict, 'match');
  assert.equal(evalRecords[0].estimatedCostUsd, null);
  assert.equal(rawSequences[0].integerSequences[0].length, 300);

  // Feed collected JSONL directly into scripts/model-detector-eval.ts
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aiplans-blind-e2e-'));
  try {
    const jsonlPath = path.join(tmp, 'eval.jsonl');
    fs.writeFileSync(jsonlPath, `${evalRecords.map((r) => JSON.stringify(r)).join('\n')}\n`);
    const out = execFileSync(
      'npx',
      ['tsx', 'scripts/model-detector-eval.ts', '--input', jsonlPath, '--mode', 'pilot'],
      { cwd: process.cwd(), encoding: 'utf8' },
    );
    const parsed = JSON.parse(out) as {
      strataCount: number;
      summaries: { releaseApproved: boolean; costSummary: { costKnownSampleCount: number; meanCostUsd: number | null } }[];
    };
    assert.equal(parsed.strataCount, 1);
    assert.equal(parsed.summaries[0].releaseApproved, false);
    assert.equal(parsed.summaries[0].costSummary.costKnownSampleCount, 0);
    assert.equal(parsed.summaries[0].costSummary.meanCostUsd, null);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Codex PR #532 R2 P2: empty Responses content_filter is classified as upstream_error, NOT truncated', () => {
  const probe = generateCsp7Probe('0'.repeat(64), 'en');
  const res = verifyCsp7Response(probe, '', { finishReason: 'incomplete:content_filter' });
  assert.equal(res.status, 'upstream_error');
});

test('Codex PR #532 R3 P1: insufficient_replies in ModelTrace is excluded from OOD denominator (blocks release), while full-round abstention still counts as OOD rejection', async () => {
  const seq300 = Array.from({ length: 300 }, (_, i) => (i % 355) + 1).join(', ');
  const mockResponsesFetch = (async () => new Response(
    JSON.stringify({ status: 'completed', output_text: seq300 }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  )) as typeof fetch;

  const oodTargets = validateBlindCollectConfig([
    {
      targetId: 't-ood-insuff',
      protocol: 'openai_responses',
      endpoint: 'https://api.example.com/v1',
      apiKeyEnv: 'TEST_KEY',
      claimedModel: 'gpt-6.3-astra',
      cohort: 'claimed_indexed_actual_ood',
      stratumClient: 'direct',
      roundsPerSample: 3,
      samples: 20,
    },
  ]);

  // Case A: Dubias has 3 valid rounds and attributes, but ModelTrace has only 1 valid round -> MUST be incomplete (verdict=null), NOT OOD rejection
  const insufficientModelTraceScorer: DualEngineScorerFn = ({ claimedModel }) => ({
    indexedModels: new Set([claimedModel]),
    dubias: {
      engine: 'dubias',
      status: 'attributed',
      validRoundCount: 3,
      topCandidates: [{ modelId: claimedModel, probability: 0.9 }],
      attributedModel: claimedModel,
      reason: 'mock dubias attributed',
    },
    modeltrace: {
      engine: 'modeltrace',
      status: 'insufficient_replies',
      validRoundCount: 1,
      topCandidates: [],
      attributedModel: null,
      reason: 'requires 3 valid rounds (got 1)',
    },
  });

  const { evalRecords: oodInsuffRecords } = await collectAndScoreTargets({
    targets: oodTargets,
    env: { TEST_KEY: 'sk-synthetic' },
    fetcher: mockResponsesFetch,
    scorer: insufficientModelTraceScorer,
  });

  assert.equal(oodInsuffRecords.length, 20);
  for (const rec of oodInsuffRecords) {
    assert.equal(rec.verdict, null);
    assert.equal(rec.failureKind, 'invalid_reply');
  }

  // Merge with 189 genuine matches + 20 mismatch detections -> production_release MUST still reject (OOD completed=0)
  const stratum = { model: 'gpt-6.3-astra', protocol: 'openai_responses', client: 'direct' };
  const mkRec = (id: string, cohort: EvalSampleRecord['cohort'], verdict: EvalSampleRecord['verdict']): EvalSampleRecord => ({
    sampleId: id,
    stratum,
    cohort,
    verdict,
    failureKind: 'none',
    tokensUsed: { input: 100, output: 100 },
    estimatedCostUsd: null,
  });
  const merged: EvalSampleRecord[] = [
    ...Array.from({ length: 189 }, (_, i) => mkRec(`g-${i}`, 'in_library_genuine', 'match')),
    ...Array.from({ length: 20 }, (_, i) => mkRec(`m-${i}`, 'in_library_mismatch', 'mismatch')),
    ...oodInsuffRecords,
  ];
  const gateInsuff = evaluateStratumGate('gpt-6.3-astra|openai_responses|direct', merged, 'production_release');
  assert.equal(gateInsuff.oodRejectionRate.total, 0);
  assert.equal(gateInsuff.releaseApproved, false);

  // Case B: Both engines have >=3 valid rounds and ModelTrace abstains on low confidence -> valid OOD rejection
  const validAbstentionScorer: DualEngineScorerFn = ({ claimedModel }) => ({
    indexedModels: new Set([claimedModel]),
    dubias: {
      engine: 'dubias',
      status: 'attributed',
      validRoundCount: 3,
      topCandidates: [{ modelId: claimedModel, probability: 0.7 }],
      attributedModel: claimedModel,
      reason: 'mock dubias attributed',
    },
    modeltrace: {
      engine: 'modeltrace',
      status: 'abstained',
      validRoundCount: 3,
      topCandidates: [{ modelId: claimedModel, probability: 0.35 }],
      unknownProbability: 0.4,
      attributedModel: null,
      reason: 'low confidence abstention',
    },
  });

  const { evalRecords: oodAbstainRecords } = await collectAndScoreTargets({
    targets: oodTargets.slice(0, 1),
    env: { TEST_KEY: 'sk-synthetic' },
    fetcher: mockResponsesFetch,
    scorer: validAbstentionScorer,
  });
  assert.equal(oodAbstainRecords[0].verdict, 'inconclusive');
  assert.equal(oodAbstainRecords[0].failureKind, 'model_abstention');
});

test('Codex PR #532 R3 P2: explicit null prices yield null cost (not 0), explicit 0 preserves $0, non-numbers throw', async () => {
  const base = {
    protocol: 'openai_responses',
    endpoint: 'https://api.example.com/v1',
    apiKeyEnv: 'TEST_KEY',
    claimedModel: 'gpt-6.3-astra',
    cohort: 'in_library_genuine',
    stratumClient: 'direct',
    roundsPerSample: 3,
    samples: 1,
  };

  // Explicit null prices -> treated as unknown (undefined on target, null estimatedCostUsd)
  const nullPriced = validateBlindCollectConfig([
    { ...base, targetId: 't-null-price', inputPricePerMTok: null, outputPricePerMTok: null },
  ]);
  assert.equal(nullPriced[0].inputPricePerMTok, undefined);
  assert.equal(nullPriced[0].outputPricePerMTok, undefined);

  // Explicit 0 prices -> preserved as 0
  const zeroPriced = validateBlindCollectConfig([
    { ...base, targetId: 't-zero-price', inputPricePerMTok: 0, outputPricePerMTok: 0 },
  ]);
  assert.equal(zeroPriced[0].inputPricePerMTok, 0);
  assert.equal(zeroPriced[0].outputPricePerMTok, 0);

  // Non-number strings (e.g. "0" or "") MUST be rejected
  assert.throws(
    () => validateBlindCollectConfig([{ ...base, targetId: 't-str-price', inputPricePerMTok: '0' }]),
    RangeError,
  );

  const seq300 = Array.from({ length: 300 }, (_, i) => (i % 355) + 1).join(', ');
  const mockFetch = (async () => new Response(
    JSON.stringify({ status: 'completed', output_text: seq300 }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  )) as typeof fetch;

  const rawNull = await collectRawSequences({ targets: nullPriced, env: { TEST_KEY: 'sk-1' }, fetcher: mockFetch });
  assert.equal(rawNull[0].estimatedCostUsd, null);

  const rawZero = await collectRawSequences({ targets: zeroPriced, env: { TEST_KEY: 'sk-1' }, fetcher: mockFetch });
  assert.equal(rawZero[0].estimatedCostUsd, 0);
});

test('Codex PR #532 R3 P2 & scorer isolation: missing env key on later target fails preflight with 0 requests; scorer receives no cohort and separated valid sequences', async () => {
  const base = {
    protocol: 'openai_responses',
    endpoint: 'https://api.example.com/v1',
    claimedModel: 'gpt-6.3-astra',
    cohort: 'in_library_genuine',
    stratumClient: 'direct',
    roundsPerSample: 4,
    samples: 1,
  };
  const twoTargets = validateBlindCollectConfig([
    { ...base, targetId: 't-1', apiKeyEnv: 'KEY_ONE' },
    { ...base, targetId: 't-2', apiKeyEnv: 'KEY_TWO' },
  ]);

  let requestCount = 0;
  const countingFetch = (async () => {
    requestCount += 1;
    return new Response('{}', { status: 200 });
  }) as typeof fetch;

  await assert.rejects(
    () => collectRawSequences({ targets: twoTargets, env: { KEY_ONE: 'sk-1' }, fetcher: countingFetch }),
    /KEY_TWO/,
  );
  assert.equal(requestCount, 0);

  // Verify blind scorer isolation (no `cohort`) and valid sequence filtering (10-int invalid round separated from 300-int valid rounds)
  const seq10 = Array.from({ length: 10 }, (_, i) => i + 1).join(', ');
  const seq300 = Array.from({ length: 300 }, (_, i) => (i % 355) + 1).join(', ');
  let callIdx = 0;
  const mixedFetch = (async () => {
    callIdx += 1;
    const text = callIdx === 1 ? seq10 : seq300;
    return new Response(
      JSON.stringify({ status: 'completed', output_text: text }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) as typeof fetch;

  let sawCohortKey = false;
  let sawSampleIdKey = false;
  let seenBlindToken = '';
  let seenValidLengths: number[] = [];
  let seenRoundFlags: boolean[] = [];

  const inspectingScorer: DualEngineScorerFn = (input) => {
    sawCohortKey = 'cohort' in (input as Record<string, unknown>);
    sawSampleIdKey = 'sampleId' in (input as Record<string, unknown>);
    seenBlindToken = input.blindSampleToken;
    seenValidLengths = input.validIntegerSequences.map((s) => s.length);
    seenRoundFlags = input.rounds.map((r) => r.valid);
    return {
      indexedModels: new Set([input.claimedModel]),
      dubias: {
        engine: 'dubias',
        status: 'attributed',
        validRoundCount: input.validIntegerSequences.length,
        topCandidates: [{ modelId: input.claimedModel, probability: 0.9 }],
        attributedModel: input.claimedModel,
        reason: 'ok',
      },
      modeltrace: {
        engine: 'modeltrace',
        status: 'attributed',
        validRoundCount: input.validIntegerSequences.length,
        topCandidates: [{ modelId: input.claimedModel, probability: 0.9 }],
        attributedModel: input.claimedModel,
        reason: 'ok',
      },
    };
  };

  const { rawSequences } = await collectAndScoreTargets({
    targets: [twoTargets[0]],
    env: { KEY_ONE: 'sk-1' },
    fetcher: mixedFetch,
    scorer: inspectingScorer,
  });

  assert.equal(sawCohortKey, false);
  assert.equal(sawSampleIdKey, false);
  assert.match(seenBlindToken, /^blind-\d{4}$/);
  assert.equal(seenBlindToken.includes('t-1'), false);
  assert.deepEqual(seenValidLengths, [300, 300, 300]);
  assert.deepEqual(seenRoundFlags, [false, true, true, true]);
  assert.deepEqual(rawSequences[0].integerSequences.map((s) => s.length), [10, 300, 300, 300]);
});

test('Codex PR #532 R4 P2: NaN or non-integer validRoundCount from scorer is rejected as incomplete (never counted as OOD abstention)', async () => {
  const seq300 = Array.from({ length: 300 }, (_, i) => (i % 355) + 1).join(', ');
  const mockFetch = (async () => new Response(
    JSON.stringify({ status: 'completed', output_text: seq300 }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  )) as typeof fetch;

  const targets = validateBlindCollectConfig([
    {
      targetId: 'ood-secret-group',
      protocol: 'openai_responses',
      endpoint: 'https://api.example.com/v1',
      apiKeyEnv: 'TEST_KEY',
      claimedModel: 'gpt-6.3-astra',
      cohort: 'claimed_indexed_actual_ood',
      stratumClient: 'direct',
      roundsPerSample: 3,
      samples: 1,
    },
  ]);

  const nanRoundScorer: DualEngineScorerFn = ({ claimedModel }) => ({
    indexedModels: new Set([claimedModel]),
    dubias: {
      engine: 'dubias',
      status: 'abstained',
      validRoundCount: Number.NaN,
      topCandidates: [],
      attributedModel: null,
      reason: 'nan bug',
    },
    modeltrace: {
      engine: 'modeltrace',
      status: 'abstained',
      validRoundCount: 3,
      topCandidates: [],
      attributedModel: null,
      reason: 'abstained',
    },
  });

  const { evalRecords } = await collectAndScoreTargets({
    targets,
    env: { TEST_KEY: 'sk-1' },
    fetcher: mockFetch,
    scorer: nanRoundScorer,
  });
  assert.equal(evalRecords[0].verdict, null);
  assert.equal(evalRecords[0].failureKind, 'invalid_reply');
});

test('PR B3-a E2E: offline --score-raw loads SHA-256 verified .bin reference profiles and produces eval JSONL for model-detector-eval.ts', async () => {
  const makeDist = (center: number) => {
    const arr = new Float32Array(REFERENCE_VOCAB_SIZE);
    let sum = 0;
    for (let i = 0; i < REFERENCE_VOCAB_SIZE; i++) {
      const d = Math.abs(i - center);
      arr[i] = d <= 6 ? Math.exp(-(d * d) / 18) + 0.0002 : 0.0002;
      sum += arr[i];
    }
    for (let i = 0; i < REFERENCE_VOCAB_SIZE; i++) arr[i] /= sum;
    return arr;
  };
  const profiles: ReferenceModelProfile[] = [
    { modelId: 'gpt-6.3-astra', distribution: makeDist(30) },
    { modelId: 'claude-opus-5-5', distribution: makeDist(280) },
  ];
  const binBytes = encodeReferenceProfilesBin(profiles);
  const hash = await sha256Hex(binBytes);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aiplans-b3a-e2e-'));
  try {
    const binName = `ref.${hash.slice(0, 8)}.bin`;
    fs.writeFileSync(path.join(tmp, binName), binBytes);
    const manifestPath = path.join(tmp, 'manifest.json');
    fs.writeFileSync(manifestPath, JSON.stringify({
      schemaVersion: 1,
      generatedAt: '2026-12-24T00:00:00Z',
      pinnedUpstreamCommits: { dubias: '567fb2bf', modeltrace: '9dfc8ae9' },
      indexedModels: ['gpt-6.3-astra', 'claude-opus-5-5'],
      assets: [{ id: 'reference-profiles', path: `/model-detector/${binName}`, sha256: hash, bytes: binBytes.byteLength }],
    }));

    // Build synthetic replies peaked near index 30 (integers 25..37 -> genuine gpt-6.3-astra)
    const peakedSeq = Array.from({ length: 300 }, (_, i) => 27 + (i % 9));
    const rawPath = path.join(tmp, 'raw.jsonl');
    fs.writeFileSync(rawPath, `${JSON.stringify({
      sampleId: 'vendor-trial-1',
      stratum: { model: 'gpt-6.3-astra', protocol: 'openai_responses', client: 'direct' },
      cohort: 'in_library_genuine',
      integerSequences: [peakedSeq, peakedSeq, peakedSeq],
      roundValidity: [true, true, true],
      validRounds: 3,
      networkErrors: 0,
      invalidReplies: 0,
      tokensUsed: { input: 120, output: 900 },
      estimatedCostUsd: null,
      collectedAt: '2026-12-24T16:55:00Z',
    })}\n`);

    const scored = await scoreRawSequencesFileWithLocalManifest({
      rawSequencesPath: rawPath,
      manifestPath,
      assetDir: tmp,
      assetId: 'reference-profiles',
    });
    assert.equal(scored.length, 1);
    assert.equal(scored[0].verdict, 'match');
    assert.equal(scored[0].failureKind, 'none');

    // Also exercise CLI --score-raw -> model-detector-eval.ts
    const outPath = path.join(tmp, 'eval.jsonl');
    execFileSync('npx', [
      'tsx', 'scripts/model-detector-blind-collect.ts',
      '--score-raw', rawPath,
      '--manifest', manifestPath,
      '--asset-dir', tmp,
      '--out', outPath,
    ], { cwd: process.cwd(), stdio: 'pipe' });

    const evalOut = execFileSync('npx', [
      'tsx', 'scripts/model-detector-eval.ts',
      '--input', outPath,
      '--mode', 'pilot',
    ], { cwd: process.cwd(), encoding: 'utf8' });
    const summary = JSON.parse(evalOut) as { strataCount: number; summaries: { genuineFpr: { successes: number; total: number } }[] };
    assert.equal(summary.strataCount, 1);
    assert.equal(summary.summaries[0].genuineFpr.successes, 0);
    assert.equal(summary.summaries[0].genuineFpr.total, 1);

    // Codex PR #535 P1: 1-integer rounds falsely flagged roundValidity=[true,true,true] MUST be rejected (never pass gate)
    const forgedShortPath = path.join(tmp, 'forged-short.jsonl');
    fs.writeFileSync(forgedShortPath, `${JSON.stringify({
      sampleId: 'forged-1',
      stratum: { model: 'gpt-6.3-astra', protocol: 'openai_responses', client: 'direct' },
      cohort: 'in_library_genuine',
      integerSequences: [[30], [30], [30]],
      roundValidity: [true, true, true],
      validRounds: 3,
      networkErrors: 0,
      invalidReplies: 0,
      tokensUsed: { input: 10, output: 10 },
      estimatedCostUsd: null,
      collectedAt: '2026-12-24T17:15:00Z',
    })}\n`);
    await assert.rejects(
      () => scoreRawSequencesFileWithLocalManifest({
        rawSequencesPath: forgedShortPath,
        manifestPath,
        assetDir: tmp,
        assetId: 'reference-profiles',
      }),
      /contradicts sequence length/,
    );

    // Codex PR #535 P2: manifest.indexedModels mismatching binary profile set MUST be rejected
    const mismatchManifestPath = path.join(tmp, 'manifest-mismatch.json');
    fs.writeFileSync(mismatchManifestPath, JSON.stringify({
      schemaVersion: 1,
      generatedAt: '2026-12-24T00:00:00Z',
      pinnedUpstreamCommits: { dubias: '567fb2bf', modeltrace: '9dfc8ae9' },
      indexedModels: ['claude-opus-5-5'], // missing gpt-6.3-astra which is in the bin
      assets: [{ id: 'reference-profiles', path: `/model-detector/${binName}`, sha256: hash, bytes: binBytes.byteLength }],
    }));
    await assert.rejects(
      () => scoreRawSequencesFileWithLocalManifest({
        rawSequencesPath: rawPath,
        manifestPath: mismatchManifestPath,
        assetDir: tmp,
        assetId: 'reference-profiles',
      }),
      /indexedModels mismatch/,
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
