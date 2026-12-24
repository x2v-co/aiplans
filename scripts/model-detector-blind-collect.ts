#!/usr/bin/env tsx
/**
 * Local operator harness for blind evaluation data collection (PR B2-b).
 * - Reads API key ONLY from process.env[config.apiKeyEnv] (never written to output JSONL).
 * - Supports --dry-run to validate the evaluation plan offline with zero network calls.
 * - Produces sanitized observation JSONL ready for scoring and `scripts/model-detector-eval.ts`.
 */
import fs from 'node:fs';
import { DUBIAS_PROTOCOL, isValidDubiasReply } from '../src/lib/model-detector/protocols';
import { executeDirectProbe, type DetectorProtocol } from '../src/lib/model-detector/direct-client';

export type BlindCollectTarget = {
  targetId: string;
  protocol: DetectorProtocol;
  endpoint: string;
  apiKeyEnv: string;
  claimedModel: string;
  stratumClient: string;
  roundsPerSample: number;
  samples: number;
};

const DUBIAS_PROMPT =
  'List about 300 integers from 1 to 355, picking whatever comes to mind. Output only comma-separated integers with no extra commentary.';

function parseArgs(argv: string[]) {
  let configPath = '';
  let outPath = '';
  let dryRun = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--config' && argv[i + 1]) configPath = argv[++i];
    else if (argv[i] === '--out' && argv[i + 1]) outPath = argv[++i];
    else if (argv[i] === '--dry-run') dryRun = true;
  }
  if (!configPath) throw new Error('Missing required --config <targets.json>');
  return { configPath, outPath, dryRun };
}

async function main() {
  const { configPath, outPath, dryRun } = parseArgs(process.argv.slice(2));
  const targets = JSON.parse(fs.readFileSync(configPath, 'utf8')) as BlindCollectTarget[];
  if (!Array.isArray(targets) || targets.length === 0) {
    throw new Error('Config must be a non-empty array of BlindCollectTarget');
  }

  if (dryRun) {
    console.log(JSON.stringify({
      dryRun: true,
      targets: targets.map((t) => ({
        targetId: t.targetId,
        protocol: t.protocol,
        claimedModel: t.claimedModel,
        samples: t.samples,
        roundsPerSample: t.roundsPerSample,
        hasKeyEnv: Boolean(process.env[t.apiKeyEnv]),
      })),
    }, null, 2));
    return;
  }

  if (!outPath) throw new Error('Missing required --out <observations.jsonl> when not in --dry-run');

  const lines: string[] = [];
  for (const target of targets) {
    const apiKey = process.env[target.apiKeyEnv];
    if (!apiKey) throw new Error(`Missing environment variable ${target.apiKeyEnv} for target ${target.targetId}`);
    const rounds = Math.max(DUBIAS_PROTOCOL.requiredValidRounds, target.roundsPerSample);
    for (let s = 0; s < target.samples; s++) {
      let validRounds = 0;
      let networkErrors = 0;
      const counts: number[] = [];
      for (let r = 0; r < rounds; r++) {
        const res = await executeDirectProbe({
          protocol: target.protocol,
          endpoint: target.endpoint,
          apiKey,
          model: target.claimedModel,
          prompt: DUBIAS_PROMPT,
        });
        if (!res.ok) {
          networkErrors += 1;
          continue;
        }
        const check = isValidDubiasReply(res.text, DUBIAS_PROTOCOL.requestedCount);
        counts.push(check.count);
        if (check.accepted) validRounds += 1;
      }
      lines.push(JSON.stringify({
        sampleId: `${target.targetId}-${s + 1}`,
        stratum: { model: target.claimedModel, protocol: target.protocol, client: target.stratumClient },
        validRounds,
        networkErrors,
        acceptedCounts: counts,
        collectedAt: new Date().toISOString(),
      }));
    }
  }
  fs.writeFileSync(outPath, `${lines.join('\n')}\n`, 'utf8');
  console.log(`Wrote ${lines.length} sanitized observation record(s) to ${outPath}`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
