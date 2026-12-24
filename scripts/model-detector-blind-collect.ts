#!/usr/bin/env tsx
/**
 * Local operator harness for blind evaluation data collection & scoring (PR B2-b).
 * - Shares strict runtime config validation between --dry-run and live runs.
 * - Reads API key ONLY from process.env[config.apiKeyEnv] (never written to output JSONL).
 * - Preserves parsed integer sequences for offline re-scoring.
 * - NEVER fabricates default OOD abstention EvalSampleRecords without a real scorer:
 *   CLI live mode collects raw sequences only (--raw-sequences-out); emitting EvalSampleRecord
 *   requires calling `collectAndScoreTargets` with an explicit real DualEngineScorerFn.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  executeDirectProbe,
  validateModelIdentifier,
  validateTargetEndpoint,
  type DetectorProtocol,
} from '../src/lib/model-detector/direct-client';
import {
  validateEvalSampleRecord,
  type EvalCohort,
  type EvalSampleRecord,
} from '../src/lib/model-detector/eval-metrics';
import {
  combineDualEngineDecisions,
  DUBIAS_PROTOCOL,
  isValidDubiasReply,
  MODELTRACE_PROTOCOL,
  parseIntegerSequence,
  type SingleEngineDecision,
} from '../src/lib/model-detector/protocols';
import { sha256Hex, validateReferenceManifest } from '../src/lib/model-detector/reference-loader';
import {
  createDualEngineReferenceScorer,
  decodeReferenceProfilesBin,
  MIN_VALID_INTEGERS_PER_ROUND,
} from '../src/lib/model-detector/reference-scorer';

export type BlindCollectTarget = {
  targetId: string;
  protocol: DetectorProtocol;
  endpoint: string;
  apiKeyEnv: string;
  claimedModel: string;
  cohort: EvalCohort;
  stratumClient: string;
  roundsPerSample: number;
  samples: number;
  inputPricePerMTok?: number;
  outputPricePerMTok?: number;
};

export type RawSequenceRecord = {
  sampleId: string;
  stratum: { model: string; protocol: string; client: string };
  cohort: EvalCohort;
  integerSequences: number[][];
  roundValidity: boolean[];
  validRounds: number;
  networkErrors: number;
  invalidReplies: number;
  tokensUsed: { input: number; output: number };
  estimatedCostUsd: number | null;
  collectedAt: string;
};

/**
 * Blind input passed to the scorer:
 * - Ground-truth `cohort` is omitted.
 * - Real `sampleId` (which embeds `targetId`) is replaced by an opaque sequential `blindSampleToken`
 *   so the scorer cannot infer cohort/group membership from target naming conventions.
 * - Valid sequences are explicitly separated from invalid rounds.
 */
export type BlindScorerInput = {
  blindSampleToken: string;
  claimedModel: string;
  protocol: DetectorProtocol;
  stratumClient: string;
  validIntegerSequences: number[][];
  rounds: Array<{ sequence: number[]; valid: boolean }>;
  validRounds: number;
};

export type DualEngineScorerFn = (params: BlindScorerInput) => {
  indexedModels: ReadonlySet<string>;
  dubias: SingleEngineDecision;
  modeltrace: SingleEngineDecision;
};

const VALID_PROTOCOLS = new Set<DetectorProtocol>([
  'openai_chat',
  'openai_responses',
  'anthropic_messages',
  'gemini_generate',
]);
const VALID_COHORTS = new Set<EvalCohort>([
  'in_library_genuine',
  'in_library_mismatch',
  'claimed_indexed_actual_ood',
  'claimed_unindexed',
]);

export const DUBIAS_PROMPT =
  'List about 300 integers from 1 to 355, picking whatever comes to mind. Output only comma-separated integers with no extra commentary.';

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Shared strict config validator used by BOTH --dry-run and live collection. */
export function validateBlindCollectConfig(raw: unknown): BlindCollectTarget[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new TypeError('Config must be a non-empty JSON array of BlindCollectTarget');
  }
  const seenTargets = new Set<string>();
  return raw.map((item, idx) => {
    const label = `config[${idx}]`;
    if (!isRecord(item)) throw new TypeError(`${label}: expected object`);
    if (typeof item.targetId !== 'string') {
      throw new TypeError(`${label}.targetId must be a non-empty string`);
    }
    const targetId = item.targetId.trim();
    if (!targetId) {
      throw new TypeError(`${label}.targetId must be a non-empty string`);
    }
    if (seenTargets.has(targetId)) {
      throw new RangeError(`${label}.targetId "${targetId}" is duplicated`);
    }
    seenTargets.add(targetId);

    if (typeof item.protocol !== 'string' || !VALID_PROTOCOLS.has(item.protocol as DetectorProtocol)) {
      throw new RangeError(`${label}.protocol invalid`);
    }
    if (typeof item.endpoint !== 'string') throw new TypeError(`${label}.endpoint must be a string`);
    validateTargetEndpoint(item.endpoint);

    if (typeof item.apiKeyEnv !== 'string' || !/^[A-Z0-9_]+$/i.test(item.apiKeyEnv)) {
      throw new TypeError(`${label}.apiKeyEnv must be a valid env var name`);
    }
    if (typeof item.claimedModel !== 'string') throw new TypeError(`${label}.claimedModel must be a string`);
    const claimedModel = validateModelIdentifier(item.claimedModel);

    if (typeof item.cohort !== 'string' || !VALID_COHORTS.has(item.cohort as EvalCohort)) {
      throw new RangeError(`${label}.cohort invalid`);
    }
    if (typeof item.stratumClient !== 'string' || !item.stratumClient.trim()) {
      throw new TypeError(`${label}.stratumClient must be a non-empty string`);
    }
    if (typeof item.roundsPerSample !== 'number' || !Number.isInteger(item.roundsPerSample) || item.roundsPerSample < 1) {
      throw new RangeError(`${label}.roundsPerSample must be a positive integer`);
    }
    if (typeof item.samples !== 'number' || !Number.isInteger(item.samples) || item.samples < 1) {
      throw new RangeError(`${label}.samples must be a positive integer`);
    }

    let inputPricePerMTok: number | undefined;
    let outputPricePerMTok: number | undefined;
    if (item.inputPricePerMTok !== undefined && item.inputPricePerMTok !== null) {
      if (typeof item.inputPricePerMTok !== 'number' || !Number.isFinite(item.inputPricePerMTok) || item.inputPricePerMTok < 0) {
        throw new RangeError(`${label}.inputPricePerMTok must be a finite nonnegative number or null`);
      }
      inputPricePerMTok = item.inputPricePerMTok;
    }
    if (item.outputPricePerMTok !== undefined && item.outputPricePerMTok !== null) {
      if (typeof item.outputPricePerMTok !== 'number' || !Number.isFinite(item.outputPricePerMTok) || item.outputPricePerMTok < 0) {
        throw new RangeError(`${label}.outputPricePerMTok must be a finite nonnegative number or null`);
      }
      outputPricePerMTok = item.outputPricePerMTok;
    }

    return {
      targetId,
      protocol: item.protocol as DetectorProtocol,
      endpoint: item.endpoint.trim(),
      apiKeyEnv: item.apiKeyEnv,
      claimedModel,
      cohort: item.cohort as EvalCohort,
      stratumClient: item.stratumClient.trim(),
      roundsPerSample: item.roundsPerSample,
      samples: item.samples,
      ...(inputPricePerMTok !== undefined ? { inputPricePerMTok } : {}),
      ...(outputPricePerMTok !== undefined ? { outputPricePerMTok } : {}),
    };
  });
}

export async function collectRawSequences(params: {
  targets: readonly BlindCollectTarget[];
  env: Record<string, string | undefined>;
  fetcher?: typeof fetch;
}): Promise<RawSequenceRecord[]> {
  // Preflight check ALL required API keys before issuing any paid request.
  const missingKeys: string[] = [];
  for (const target of params.targets) {
    const val = params.env[target.apiKeyEnv];
    if (!val || !val.trim()) {
      missingKeys.push(`${target.apiKeyEnv} (target ${target.targetId})`);
    }
  }
  if (missingKeys.length > 0) {
    throw new Error(`Missing required environment variable(s) before collection: ${missingKeys.join(', ')}`);
  }

  const rawSequences: RawSequenceRecord[] = [];
  for (const target of params.targets) {
    const apiKey = params.env[target.apiKeyEnv]!.trim();
    const effectiveRounds = Math.max(DUBIAS_PROTOCOL.requiredValidRounds, target.roundsPerSample);

    for (let s = 0; s < target.samples; s++) {
      const sampleId = `${target.targetId}-${s + 1}`;
      const integerSequences: number[][] = [];
      const roundValidity: boolean[] = [];
      let validRounds = 0;
      let networkErrors = 0;
      let invalidReplies = 0;
      let estInputTokens = 0;
      let estOutputTokens = 0;

      for (let r = 0; r < effectiveRounds; r++) {
        estInputTokens += Math.ceil(DUBIAS_PROMPT.length / 4);
        const res = await executeDirectProbe({
          protocol: target.protocol,
          endpoint: target.endpoint,
          apiKey,
          model: target.claimedModel,
          prompt: DUBIAS_PROMPT,
          fetcher: params.fetcher,
        });
        if (!res.ok) {
          networkErrors += 1;
          continue;
        }
        estOutputTokens += Math.ceil(res.text.length / 4);
        const seq = parseIntegerSequence(res.text, DUBIAS_PROTOCOL.minInt, DUBIAS_PROTOCOL.maxInt);
        integerSequences.push(seq);
        const check = isValidDubiasReply(res.text, DUBIAS_PROTOCOL.requestedCount);
        roundValidity.push(check.accepted);
        if (check.accepted) validRounds += 1;
        else invalidReplies += 1;
      }

      const hasPrices = target.inputPricePerMTok !== undefined && target.outputPricePerMTok !== undefined;
      const estimatedCostUsd = hasPrices
        ? (estInputTokens * target.inputPricePerMTok! + estOutputTokens * target.outputPricePerMTok!) / 1e6
        : null;

      rawSequences.push({
        sampleId,
        stratum: { model: target.claimedModel, protocol: target.protocol, client: target.stratumClient },
        cohort: target.cohort,
        integerSequences,
        roundValidity,
        validRounds,
        networkErrors,
        invalidReplies,
        tokensUsed: { input: estInputTokens, output: estOutputTokens },
        estimatedCostUsd,
        collectedAt: new Date().toISOString(),
      });
    }
  }
  return rawSequences;
}

function isValidCompletedRoundCount(count: number, required: number): boolean {
  return Number.isInteger(count) && count >= required;
}

/**
 * Strictly validates a RawSequenceRecord and recomputes per-round validity from actual
 * integer sequences (never trusts caller-supplied roundValidity or validRounds booleans/counts).
 */
export function validateRawSequenceRecord(raw: unknown, label = 'rawRecord'): RawSequenceRecord {
  if (!isRecord(raw)) throw new TypeError(`${label}: expected JSON object`);
  if (typeof raw.sampleId !== 'string' || !raw.sampleId.trim()) {
    throw new TypeError(`${label}.sampleId must be a non-empty string`);
  }
  if (!isRecord(raw.stratum)
    || typeof raw.stratum.model !== 'string' || !raw.stratum.model.trim()
    || typeof raw.stratum.protocol !== 'string' || !VALID_PROTOCOLS.has(raw.stratum.protocol as DetectorProtocol)
    || typeof raw.stratum.client !== 'string' || !raw.stratum.client.trim()) {
    throw new TypeError(`${label}.stratum invalid`);
  }
  if (typeof raw.cohort !== 'string' || !VALID_COHORTS.has(raw.cohort as EvalCohort)) {
    throw new RangeError(`${label}.cohort invalid`);
  }
  if (!Array.isArray(raw.integerSequences)) {
    throw new TypeError(`${label}.integerSequences must be an array`);
  }
  if (!Array.isArray(raw.roundValidity) || raw.roundValidity.length !== raw.integerSequences.length) {
    throw new RangeError(`${label}.roundValidity must be a boolean array matching integerSequences length`);
  }
  if (typeof raw.validRounds !== 'number' || !Number.isInteger(raw.validRounds) || raw.validRounds < 0) {
    throw new RangeError(`${label}.validRounds must be a nonnegative integer`);
  }
  if (typeof raw.networkErrors !== 'number' || !Number.isInteger(raw.networkErrors) || raw.networkErrors < 0) {
    throw new RangeError(`${label}.networkErrors must be a nonnegative integer`);
  }
  if (typeof raw.invalidReplies !== 'number' || !Number.isInteger(raw.invalidReplies) || raw.invalidReplies < 0) {
    throw new RangeError(`${label}.invalidReplies must be a nonnegative integer`);
  }
  if (!isRecord(raw.tokensUsed)
    || typeof raw.tokensUsed.input !== 'number' || !Number.isFinite(raw.tokensUsed.input) || raw.tokensUsed.input < 0
    || typeof raw.tokensUsed.output !== 'number' || !Number.isFinite(raw.tokensUsed.output) || raw.tokensUsed.output < 0) {
    throw new RangeError(`${label}.tokensUsed invalid`);
  }
  if (raw.estimatedCostUsd !== null && (typeof raw.estimatedCostUsd !== 'number' || !Number.isFinite(raw.estimatedCostUsd) || raw.estimatedCostUsd < 0)) {
    throw new RangeError(`${label}.estimatedCostUsd must be null or finite nonnegative`);
  }

  let recomputedValidRounds = 0;
  const validatedSequences: number[][] = [];
  const validatedFlags: boolean[] = [];

  for (let i = 0; i < raw.integerSequences.length; i++) {
    const seq = raw.integerSequences[i];
    const flag = raw.roundValidity[i];
    if (typeof flag !== 'boolean') {
      throw new TypeError(`${label}.roundValidity[${i}] must be a strict boolean`);
    }
    if (!Array.isArray(seq)) {
      throw new TypeError(`${label}.integerSequences[${i}] must be an array of integers`);
    }
    const cleanSeq: number[] = [];
    for (let j = 0; j < seq.length; j++) {
      const n = seq[j];
      if (typeof n !== 'number' || !Number.isInteger(n) || n < DUBIAS_PROTOCOL.minInt || n > DUBIAS_PROTOCOL.maxInt) {
        throw new RangeError(`${label}.integerSequences[${i}][${j}] must be an integer in [${DUBIAS_PROTOCOL.minInt}, ${DUBIAS_PROTOCOL.maxInt}]`);
      }
      cleanSeq.push(n);
    }
    const recomputedValid = cleanSeq.length >= MIN_VALID_INTEGERS_PER_ROUND;
    if (flag !== recomputedValid) {
      throw new RangeError(
        `${label}.roundValidity[${i}]=${flag} contradicts sequence length ${cleanSeq.length} (min required ${MIN_VALID_INTEGERS_PER_ROUND})`,
      );
    }
    if (recomputedValid) recomputedValidRounds += 1;
    validatedSequences.push(cleanSeq);
    validatedFlags.push(recomputedValid);
  }

  if (raw.validRounds !== recomputedValidRounds) {
    throw new RangeError(
      `${label}.validRounds=${raw.validRounds} contradicts recomputed valid rounds ${recomputedValidRounds}`,
    );
  }

  return {
    sampleId: raw.sampleId,
    stratum: {
      model: raw.stratum.model,
      protocol: raw.stratum.protocol,
      client: raw.stratum.client,
    },
    cohort: raw.cohort as EvalCohort,
    integerSequences: validatedSequences,
    roundValidity: validatedFlags,
    validRounds: recomputedValidRounds,
    networkErrors: raw.networkErrors,
    invalidReplies: raw.invalidReplies,
    tokensUsed: { input: raw.tokensUsed.input, output: raw.tokensUsed.output },
    estimatedCostUsd: raw.estimatedCostUsd,
    collectedAt: typeof raw.collectedAt === 'string' ? raw.collectedAt : '',
  };
}

/**
 * Scores collected RawSequenceRecord entries with an explicit DualEngineScorerFn,
 * enforcing strict per-round sequence validation (never trusting pre-labeled flags),
 * blind input isolation (no cohort, no real sampleId/targetId), and strict integer
 * round-count validation for both engines.
 */
export function scoreRawSequences(params: {
  rawSequences: readonly RawSequenceRecord[];
  scorer: DualEngineScorerFn;
}): EvalSampleRecord[] {
  if (typeof params.scorer !== 'function') {
    throw new TypeError('scoreRawSequences requires an explicit real DualEngineScorerFn');
  }

  return params.rawSequences.map((rawInput, idx) => {
    const raw = validateRawSequenceRecord(rawInput, `rawSequences[${idx}]`);
    let verdict: EvalSampleRecord['verdict'];
    let failureKind: EvalSampleRecord['failureKind'];

    if (!isValidCompletedRoundCount(raw.validRounds, DUBIAS_PROTOCOL.requiredValidRounds)) {
      verdict = null;
      failureKind = raw.networkErrors > 0 && raw.invalidReplies === 0 ? 'network_error' : 'invalid_reply';
    } else {
      const rounds = raw.integerSequences.map((sequence, rIdx) => ({
        sequence,
        valid: raw.roundValidity[rIdx],
      }));
      const validIntegerSequences = rounds.filter((r) => r.valid).map((r) => r.sequence);

      // Ground-truth `cohort` and real `sampleId` are intentionally omitted from the blind scorer input.
      const scored = params.scorer({
        blindSampleToken: `blind-${String(idx + 1).padStart(4, '0')}`,
        claimedModel: raw.stratum.model,
        protocol: raw.stratum.protocol as DetectorProtocol,
        stratumClient: raw.stratum.client,
        validIntegerSequences,
        rounds,
        validRounds: raw.validRounds,
      });

      // Check BOTH independent engines for insufficient/invalid (including NaN/non-integer) round counts.
      const dubiasInsufficient =
        scored.dubias.status === 'insufficient_replies'
        || !isValidCompletedRoundCount(scored.dubias.validRoundCount, DUBIAS_PROTOCOL.requiredValidRounds);
      const modeltraceInsufficient =
        scored.modeltrace.status === 'insufficient_replies'
        || !isValidCompletedRoundCount(scored.modeltrace.validRoundCount, MODELTRACE_PROTOCOL.requiredValidRounds);

      if (dubiasInsufficient || modeltraceInsufficient) {
        verdict = null;
        failureKind = raw.networkErrors > 0 && raw.invalidReplies === 0 ? 'network_error' : 'invalid_reply';
      } else {
        const combined = combineDualEngineDecisions({
          claimedModel: raw.stratum.model,
          indexedModels: scored.indexedModels,
          dubias: scored.dubias,
          modeltrace: scored.modeltrace,
        });
        verdict = combined.verdict;
        failureKind = combined.verdict === 'inconclusive' ? 'model_abstention' : 'none';
      }
    }

    return validateEvalSampleRecord({
      sampleId: raw.sampleId,
      stratum: raw.stratum,
      cohort: raw.cohort,
      verdict,
      failureKind,
      tokensUsed: raw.tokensUsed,
      estimatedCostUsd: raw.estimatedCostUsd,
    }, raw.sampleId);
  });
}

/**
 * Loads a local verified reference manifest + SHA-256 checked `.bin` asset, verifies that
 * the manifest's `indexedModels` exactly matches the decoded binary profile set, and scores
 * a collected raw-sequences JSONL file offline into validated EvalSampleRecord[].
 */
export async function scoreRawSequencesFileWithLocalManifest(params: {
  rawSequencesPath: string;
  manifestPath: string;
  assetDir: string;
  assetId: string;
}): Promise<EvalSampleRecord[]> {
  const manifestRaw = JSON.parse(fs.readFileSync(params.manifestPath, 'utf8')) as unknown;
  const manifest = validateReferenceManifest(manifestRaw);
  const asset = manifest.assets.find((a) => a.id === params.assetId);
  if (!asset) {
    throw new RangeError(`Asset "${params.assetId}" not found in manifest`);
  }

  const assetFileName = path.basename(asset.path);
  const assetFullPath = path.join(params.assetDir, assetFileName);
  const bytes = new Uint8Array(fs.readFileSync(assetFullPath));
  if (bytes.byteLength !== asset.bytes) {
    throw new Error(`Asset "${asset.id}" byte length mismatch: expected ${asset.bytes}, got ${bytes.byteLength}`);
  }
  const actualHash = await sha256Hex(bytes);
  if (actualHash !== asset.sha256) {
    throw new Error(`Asset "${asset.id}" SHA-256 mismatch: expected ${asset.sha256}, got ${actualHash}`);
  }

  const profiles = decodeReferenceProfilesBin(bytes);

  // Enforce exact normalized model-set parity between manifest.indexedModels and decoded binary profiles.
  const norm = (s: string) => s.trim().toLowerCase();
  const manifestSet = new Set(manifest.indexedModels.map(norm));
  const binSet = new Set(profiles.map((p) => norm(p.modelId)));
  const missingInBin = Array.from(manifestSet).filter((m) => !binSet.has(m));
  const extraInBin = Array.from(binSet).filter((m) => !manifestSet.has(m));
  if (missingInBin.length > 0 || extraInBin.length > 0) {
    throw new RangeError(
      `Manifest indexedModels mismatch with binary "${asset.id}": missingInBin=[${missingInBin.join(', ')}], extraInBin=[${extraInBin.join(', ')}]`,
    );
  }

  const scorer = createDualEngineReferenceScorer(profiles);

  const lines = fs.readFileSync(params.rawSequencesPath, 'utf8').split(/\r?\n/).filter((l) => l.trim().length > 0);
  const rawSequences = lines.map((line, idx) =>
    validateRawSequenceRecord(JSON.parse(line) as unknown, `${params.rawSequencesPath}:${idx + 1}`),
  );

  return scoreRawSequences({ rawSequences, scorer });
}

/**
 * Collects raw integer sequences AND scores them with a mandatory real DualEngineScorerFn
 * to emit validated EvalSampleRecord entries for `scripts/model-detector-eval.ts`.
 * No default/stub abstention scorer is allowed so OOD rejection can never be forged.
 */
export async function collectAndScoreTargets(params: {
  targets: readonly BlindCollectTarget[];
  env: Record<string, string | undefined>;
  scorer: DualEngineScorerFn;
  fetcher?: typeof fetch;
}): Promise<{ evalRecords: EvalSampleRecord[]; rawSequences: RawSequenceRecord[] }> {
  if (typeof params.scorer !== 'function') {
    throw new TypeError('collectAndScoreTargets requires an explicit real DualEngineScorerFn');
  }
  const rawSequences = await collectRawSequences({
    targets: params.targets,
    env: params.env,
    fetcher: params.fetcher,
  });

  const evalRecords = scoreRawSequences({
    rawSequences,
    scorer: params.scorer,
  });

  return { evalRecords, rawSequences };
}

function parseArgs(argv: string[]) {
  let configPath = '';
  let rawSeqPath = '';
  let scoreRawPath = '';
  let manifestPath = '';
  let assetDir = '';
  let assetId = 'reference-profiles';
  let outPath = '';
  let dryRun = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--config' && argv[i + 1]) configPath = argv[++i];
    else if (argv[i] === '--raw-sequences-out' && argv[i + 1]) rawSeqPath = argv[++i];
    else if (argv[i] === '--score-raw' && argv[i + 1]) scoreRawPath = argv[++i];
    else if (argv[i] === '--manifest' && argv[i + 1]) manifestPath = argv[++i];
    else if (argv[i] === '--asset-dir' && argv[i + 1]) assetDir = argv[++i];
    else if (argv[i] === '--asset-id' && argv[i + 1]) assetId = argv[++i];
    else if (argv[i] === '--out' && argv[i + 1]) outPath = argv[++i];
    else if (argv[i] === '--dry-run') dryRun = true;
  }
  return { configPath, rawSeqPath, scoreRawPath, manifestPath, assetDir, assetId, outPath, dryRun };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.scoreRawPath) {
    if (!args.manifestPath || !args.assetDir || !args.outPath) {
      throw new Error('--score-raw requires --manifest <manifest.json> --asset-dir <dir> --out <eval.jsonl>');
    }
    const evalRecords = await scoreRawSequencesFileWithLocalManifest({
      rawSequencesPath: args.scoreRawPath,
      manifestPath: args.manifestPath,
      assetDir: args.assetDir,
      assetId: args.assetId,
    });
    fs.writeFileSync(args.outPath, `${evalRecords.map((r) => JSON.stringify(r)).join('\n')}\n`, 'utf8');
    console.log(`Scored ${evalRecords.length} record(s) to ${args.outPath}`);
    return;
  }

  if (!args.configPath) throw new Error('Missing required --config <targets.json>');
  const raw = JSON.parse(fs.readFileSync(args.configPath, 'utf8')) as unknown;
  const targets = validateBlindCollectConfig(raw);

  if (args.dryRun) {
    console.log(JSON.stringify({
      dryRun: true,
      targets: targets.map((t) => {
        const effectiveRoundsPerSample = Math.max(DUBIAS_PROTOCOL.requiredValidRounds, t.roundsPerSample);
        return {
          targetId: t.targetId,
          protocol: t.protocol,
          cohort: t.cohort,
          claimedModel: t.claimedModel,
          samples: t.samples,
          effectiveRoundsPerSample,
          totalPlannedRequests: t.samples * effectiveRoundsPerSample,
          hasKeyEnv: Boolean(process.env[t.apiKeyEnv]),
        };
      }),
    }, null, 2));
    return;
  }

  if (!args.rawSeqPath) {
    throw new Error('Missing required --raw-sequences-out <raw-sequences.jsonl> (scoring requires an explicit DualEngineScorerFn)');
  }

  const rawSequences = await collectRawSequences({ targets, env: process.env });
  fs.writeFileSync(args.rawSeqPath, `${rawSequences.map((r) => JSON.stringify(r)).join('\n')}\n`, 'utf8');
  console.log(`Wrote ${rawSequences.length} raw sequence record(s) to ${args.rawSeqPath}`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
