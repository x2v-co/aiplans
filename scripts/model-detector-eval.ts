#!/usr/bin/env tsx
/**
 * Offline blind-evaluation report runner for PR B1 (model fingerprint & capability detector).
 * Reads a local JSONL file of EvalSampleRecord entries (one judgment per line) and emits
 * per-stratum Wilson 95% intervals and release-gate decisions. Zero network, zero DB.
 *
 * Usage:
 *   npx tsx scripts/model-detector-eval.ts --input /path/to/eval-records.jsonl [--mode pilot|production_release]
 */
import fs from 'node:fs';
import { evaluateStratumGate, validateEvalSampleRecord, type EvalSampleRecord } from '../src/lib/model-detector/eval-metrics';

function parseArgs(argv: string[]) {
  let inputPath = '';
  let mode: 'pilot' | 'production_release' = 'pilot';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--input' && argv[i + 1]) {
      inputPath = argv[++i];
    } else if (argv[i] === '--mode' && argv[i + 1]) {
      const val = argv[++i];
      if (val !== 'pilot' && val !== 'production_release') {
        throw new Error(`Invalid --mode: ${val}`);
      }
      mode = val;
    }
  }
  if (!inputPath) {
    throw new Error('Missing required --input <path-to-jsonl>');
  }
  return { inputPath, mode };
}

function main() {
  const { inputPath, mode } = parseArgs(process.argv.slice(2));
  const lines = fs.readFileSync(inputPath, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);
  const byStratum = new Map<string, EvalSampleRecord[]>();
  for (let i = 0; i < lines.length; i++) {
    const rec = validateEvalSampleRecord(JSON.parse(lines[i]) as unknown, `${inputPath}:${i + 1}`);
    const key = `${rec.stratum.model}|${rec.stratum.protocol}|${rec.stratum.client}`;
    const bucket = byStratum.get(key) ?? [];
    bucket.push(rec);
    byStratum.set(key, bucket);
  }

  const summaries = Array.from(byStratum.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, recs]) => evaluateStratumGate(key, recs, mode));

  console.log(JSON.stringify({ mode, strataCount: summaries.length, summaries }, null, 2));
}

if (require.main === module) {
  main();
}
