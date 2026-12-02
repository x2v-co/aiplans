#!/usr/bin/env tsx
/** Manual only; never registered in deploy/production/seed-catalog.sh.
 * Default is an OFFLINE fakeSeedTx rehearsal (no env/database required).
 * --db rehearses real writes then ROLLBACK against an explicitly supplied DATABASE_URL.
 * Only --apply (the :apply npm script) commits. No .env files are loaded.
 */
import {
  EXPECTED_NEW_MODEL_COUNTS, OFFLINE_FIXTURE, seedStepCounts, seedGlm54, glm54SeedOptions,
} from './data/catalog-2026-12-02-glm-5-4';
import { fakeSeedTx } from './data/fake-seed-tx';
import { runRehearsable } from './db/rehearsal';

const { apply, db } = glm54SeedOptions(process.argv.slice(2));
async function main() {
  if (db) {
    if (!process.env.DATABASE_URL) throw new Error('--db/--apply requires an explicit DATABASE_URL; no .env files are loaded.');
    const { default: postgres } = await import('postgres');
    const sql = postgres(process.env.DATABASE_URL, { max: 1 });
    try {
      const steps = await runRehearsable(sql, apply, tx => seedGlm54(tx as unknown as typeof sql, true));
      console.log(JSON.stringify(steps, null, 2));
      console.log(JSON.stringify(seedStepCounts(steps), null, 2));
      console.log(apply ? 'Applied.' : 'DB rehearsal: writes executed then ROLLBACK; nothing committed.');
    } finally { await sql.end(); }
  } else {
    const fixture = fakeSeedTx(OFFLINE_FIXTURE);
    const offlineSql = {
      async begin(_isolation: string, work: (tx: typeof fixture.tx) => Promise<unknown>) {
        const before = structuredClone(fixture.data);
        try { return await work(fixture.tx); }
        catch (error) { Object.assign(fixture.data, before); throw error; }
      },
    };
    const steps = await runRehearsable(offlineSql, false, tx => seedGlm54(tx, true));
    console.log('OFFLINE fakeSeedTx rehearsal: simulated writes rolled back; no database connection or constraint validation. NOT a production dry-run.');
    console.log(JSON.stringify(seedStepCounts(steps), null, 2));
  }
  console.log('Expectation only: five existing providers, GLM-5.4 absent: 1 model / 5 channels / 9 upstream variants. Not measured against production. Manual catalog seed, open-only; do not apply until the operator says 「批准 apply seed」.');
  console.log(JSON.stringify(EXPECTED_NEW_MODEL_COUNTS, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
