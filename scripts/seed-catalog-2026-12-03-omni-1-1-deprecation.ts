#!/usr/bin/env tsx
/** Manual only. Offline by default; --db rehearses writes then ROLLBACK.
 * Only --apply commits, after separate 批准 apply seed approval. No .env loading.
 */
import {
  SEED_HELP, omni11Fixture, omni11SeedOptions, seedOmni11Deprecation, seedStepCounts,
} from './data/catalog-2026-12-03-omni-1-1-deprecation';
import { fakeSeedTx } from './data/fake-seed-tx';
import { runRehearsable } from './db/rehearsal';

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') { console.log(SEED_HELP); return; }
  const { apply, db } = omni11SeedOptions(args);
  if (db) {
    if (!process.env.DATABASE_URL) throw new Error('--db/--apply requires an explicit DATABASE_URL; no .env files are loaded.');
    const { default: postgres } = await import('postgres');
    const sql = postgres(process.env.DATABASE_URL, { max: 1 });
    try {
      const steps = await runRehearsable(sql, apply, tx => seedOmni11Deprecation(tx as unknown as typeof sql, true));
      console.log(JSON.stringify(steps, null, 2));
      console.log(JSON.stringify(seedStepCounts(steps), null, 2));
      console.log(apply ? 'Applied.' : 'DB rehearsal: writes executed then ROLLBACK; nothing committed.');
    } finally { await sql.end(); }
  } else {
    const fixture = fakeSeedTx(omni11Fixture());
    const offlineSql = {
      async begin(_isolation: string, work: (tx: typeof fixture.tx) => Promise<unknown>) {
        const before = structuredClone(fixture.data);
        try { return await work(fixture.tx); }
        catch (error) { Object.assign(fixture.data, before); throw error; }
      },
    };
    const steps = await runRehearsable(offlineSql, false, tx => seedOmni11Deprecation(tx, true));
    console.log('OFFLINE fakeSeedTx rehearsal: simulated writes rolled back; no database connection or constraint validation. NOT a production dry-run.');
    console.log(JSON.stringify(seedStepCounts(steps), null, 2));
    console.log('Fixture shape expectation: 1 model update, 6 official usage-price updates, zero inserts. Actual counts depend on existing rows.');
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
