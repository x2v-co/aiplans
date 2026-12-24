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
 * Blind input passed to the scorer: ground-truth `cohort` is intentionally omitted
 * so the scorer cannot peek at labels, and valid sequences are explicitly separated.
 */
export type BlindScorerInput = {
  sampleId: string;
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

  const targetByPrefix = new Map(params.targets.map((t) => [t.targetId, t]));
  const evalRecords: EvalSampleRecord[] = rawSequences.map((raw) => {
    const targetId = raw.sampleId.replace(/-\d+$/, '');
    const target = targetByPrefix.get(targetId)!;
    let verdict: EvalSampleRecord['verdict'];
    let failureKind: EvalSampleRecord['failureKind'];

    if (raw.validRounds < DUBIAS_PROTOCOL.requiredValidRounds) {
      verdict = null;
      failureKind = raw.networkErrors > 0 && raw.invalidReplies === 0 ? 'network_error' : 'invalid_reply';
    } else {
      const rounds = raw.integerSequences.map((sequence, idx) => ({
        sequence,
        valid: Boolean(raw.roundValidity[idx]),
      }));
      const validIntegerSequences = rounds.filter((r) => r.valid).map((r) => r.sequence);

      // Ground-truth `cohort` is intentionally NOT passed into the blind scorer.
      const scored = params.scorer({
        sampleId: raw.sampleId,
        claimedModel: target.claimedModel,
        protocol: target.protocol,
        stratumClient: target.stratumClient,
        validIntegerSequences,
        rounds,
        validRounds: raw.validRounds,
      });

      // Check BOTH independent engines for insufficient valid rounds before combining.
      // Insufficient replies in EITHER engine MUST be recorded as incomplete (excluded from denominators),
      // NEVER as model_abstention / OOD rejection.
      const dubiasInsufficient =
        scored.dubias.status === 'insufficient_replies'
        || scored.dubias.validRoundCount < DUBIAS_PROTOCOL.requiredValidRounds;
      const modeltraceInsufficient =
        scored.modeltrace.status === 'insufficient_replies'
        || scored.modeltrace.validRoundCount < MODELTRACE_PROTOCOL.requiredValidRounds;

      if (dubiasInsufficient || modeltraceInsufficient) {
        verdict = null;
        failureKind = raw.networkErrors > 0 && raw.invalidReplies === 0 ? 'network_error' : 'invalid_reply';
      } else {
        const combined = combineDualEngineDecisions({
          claimedModel: target.claimedModel,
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

  return { evalRecords, rawSequences };
}

function parseArgs(argv: string[]) {
  let configPath = '';
  let rawSeqPath = '';
  let dryRun = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--config' && argv[i + 1]) configPath = argv[++i];
    else if (argv[i] === '--raw-sequences-out' && argv[i + 1]) rawSeqPath = argv[++i];
    else if (argv[i] === '--dry-run') dryRun = true;
  }
  if (!configPath) throw new Error('Missing required --config <targets.json>');
  return { configPath, rawSeqPath, dryRun };
}

async function main() {
  const { configPath, rawSeqPath, dryRun } = parseArgs(process.argv.slice(2));
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as unknown;
  const targets = validateBlindCollectConfig(raw);

  if (dryRun) {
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

  if (!rawSeqPath) {
    throw new Error('Missing required --raw-sequences-out <raw-sequences.jsonl> (scoring requires an explicit DualEngineScorerFn)');
  }

  const rawSequences = await collectRawSequences({ targets, env: process.env });
  fs.writeFileSync(rawSeqPath, `${rawSequences.map((r) => JSON.stringify(r)).join('\n')}\n`, 'utf8');
  console.log(`Wrote ${rawSequences.length} raw sequence record(s) to ${rawSeqPath}`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
