#!/usr/bin/env tsx
/**
 * Local operator harness for blind evaluation data collection & scoring (PR B2-b).
 * - Shares strict runtime config validation between --dry-run and live runs.
 * - Reads API key ONLY from process.env[config.apiKeyEnv] (never written to output JSONL).
 * - Preserves parsed integer sequences (optional --raw-sequences-out) for offline re-scoring.
 * - Emits validated EvalSampleRecord JSONL directly consumable by `scripts/model-detector-eval.ts`.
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
  collectedAt: string;
};

export type DualEngineScorerFn = (params: {
  target: BlindCollectTarget;
  integerSequences: number[][];
  validRounds: number;
}) => {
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
    if (typeof item.targetId !== 'string' || !item.targetId.trim()) {
      throw new TypeError(`${label}.targetId must be a non-empty string`);
    }
    if (seenTargets.has(item.targetId)) {
      throw new RangeError(`${label}.targetId "${item.targetId}" is duplicated`);
    }
    seenTargets.add(item.targetId);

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

    const inputPricePerMTok = item.inputPricePerMTok === undefined ? 0 : Number(item.inputPricePerMTok);
    const outputPricePerMTok = item.outputPricePerMTok === undefined ? 0 : Number(item.outputPricePerMTok);
    if (!Number.isFinite(inputPricePerMTok) || inputPricePerMTok < 0 || !Number.isFinite(outputPricePerMTok) || outputPricePerMTok < 0) {
      throw new RangeError(`${label}: token prices must be finite nonnegative numbers`);
    }

    return {
      targetId: item.targetId.trim(),
      protocol: item.protocol as DetectorProtocol,
      endpoint: item.endpoint.trim(),
      apiKeyEnv: item.apiKeyEnv,
      claimedModel,
      cohort: item.cohort as EvalCohort,
      stratumClient: item.stratumClient.trim(),
      roundsPerSample: item.roundsPerSample,
      samples: item.samples,
      inputPricePerMTok,
      outputPricePerMTok,
    };
  });
}

/**
 * Default conservative fail-closed scorer when no external reference-bank scorer is injected:
 * - For claimed_unindexed: reports unindexed_model (intercept check).
 * - For all indexed cohorts: abstains ('inconclusive' + 'model_abstention'), never fabricating match/mismatch.
 */
export const defaultConservativeScorer: DualEngineScorerFn = ({ target, validRounds }) => {
  const indexedModels = target.cohort === 'claimed_unindexed' ? new Set<string>() : new Set<string>([target.claimedModel]);
  const abstained = (engine: 'dubias' | 'modeltrace'): SingleEngineDecision => ({
    engine,
    status: validRounds < DUBIAS_PROTOCOL.requiredValidRounds ? 'insufficient_replies' : 'abstained',
    validRoundCount: validRounds,
    topCandidates: [],
    attributedModel: null,
    reason: 'no reference-bank scorer injected (fail-closed abstention)',
  });
  return { indexedModels, dubias: abstained('dubias'), modeltrace: abstained('modeltrace') };
};

export async function collectAndScoreTargets(params: {
  targets: readonly BlindCollectTarget[];
  env: Record<string, string | undefined>;
  fetcher?: typeof fetch;
  scorer?: DualEngineScorerFn;
}): Promise<{ evalRecords: EvalSampleRecord[]; rawSequences: RawSequenceRecord[] }> {
  const scorer = params.scorer ?? defaultConservativeScorer;
  const evalRecords: EvalSampleRecord[] = [];
  const rawSequences: RawSequenceRecord[] = [];

  for (const target of params.targets) {
    const apiKey = params.env[target.apiKeyEnv];
    if (!apiKey) {
      throw new Error(`Missing environment variable ${target.apiKeyEnv} for target ${target.targetId}`);
    }
    const effectiveRounds = Math.max(DUBIAS_PROTOCOL.requiredValidRounds, target.roundsPerSample);

    for (let s = 0; s < target.samples; s++) {
      const sampleId = `${target.targetId}-${s + 1}`;
      const integerSequences: number[][] = [];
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
        if (check.accepted) validRounds += 1;
        else invalidReplies += 1;
      }

      rawSequences.push({
        sampleId,
        stratum: { model: target.claimedModel, protocol: target.protocol, client: target.stratumClient },
        cohort: target.cohort,
        integerSequences,
        collectedAt: new Date().toISOString(),
      });

      const estimatedCostUsd =
        (estInputTokens * (target.inputPricePerMTok ?? 0) + estOutputTokens * (target.outputPricePerMTok ?? 0)) / 1e6;

      let verdict: EvalSampleRecord['verdict'];
      let failureKind: EvalSampleRecord['failureKind'];

      if (validRounds < DUBIAS_PROTOCOL.requiredValidRounds) {
        verdict = null;
        failureKind = networkErrors > 0 && invalidReplies === 0 ? 'network_error' : 'invalid_reply';
      } else {
        const scored = scorer({ target, integerSequences, validRounds });
        const combined = combineDualEngineDecisions({
          claimedModel: target.claimedModel,
          indexedModels: scored.indexedModels,
          dubias: scored.dubias,
          modeltrace: scored.modeltrace,
        });
        verdict = combined.verdict;
        failureKind = combined.verdict === 'inconclusive' ? 'model_abstention' : 'none';
      }

      evalRecords.push(validateEvalSampleRecord({
        sampleId,
        stratum: { model: target.claimedModel, protocol: target.protocol, client: target.stratumClient },
        cohort: target.cohort,
        verdict,
        failureKind,
        tokensUsed: { input: estInputTokens, output: estOutputTokens },
        estimatedCostUsd,
      }, sampleId));
    }
  }

  return { evalRecords, rawSequences };
}

function parseArgs(argv: string[]) {
  let configPath = '';
  let outPath = '';
  let rawSeqPath = '';
  let dryRun = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--config' && argv[i + 1]) configPath = argv[++i];
    else if (argv[i] === '--out' && argv[i + 1]) outPath = argv[++i];
    else if (argv[i] === '--raw-sequences-out' && argv[i + 1]) rawSeqPath = argv[++i];
    else if (argv[i] === '--dry-run') dryRun = true;
  }
  if (!configPath) throw new Error('Missing required --config <targets.json>');
  return { configPath, outPath, rawSeqPath, dryRun };
}

async function main() {
  const { configPath, outPath, rawSeqPath, dryRun } = parseArgs(process.argv.slice(2));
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

  if (!outPath) throw new Error('Missing required --out <eval-records.jsonl> when not in --dry-run');

  const { evalRecords, rawSequences } = await collectAndScoreTargets({ targets, env: process.env });
  fs.writeFileSync(outPath, `${evalRecords.map((r) => JSON.stringify(r)).join('\n')}\n`, 'utf8');
  if (rawSeqPath) {
    fs.writeFileSync(rawSeqPath, `${rawSequences.map((r) => JSON.stringify(r)).join('\n')}\n`, 'utf8');
  }
  console.log(`Wrote ${evalRecords.length} validated EvalSampleRecord(s) to ${outPath}`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
