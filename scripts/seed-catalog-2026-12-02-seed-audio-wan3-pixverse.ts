#!/usr/bin/env tsx
/** Manual only, open-only; never registered in deploy/production/seed-catalog.sh.
 * Default OFFLINE fakeSeedTx rehearsal; --db writes then ROLLBACK.
 * Only --apply commits, with explicit DATABASE_URL. No .env loading.
 * Do not apply until the operator says 「批准 apply seed」.
 */
import assert from 'node:assert/strict';
import {
  catalogSeedOptions, OFFLINE_EXPECTED_COUNTS, offlineFixture,
  SEED_ID, seedCatalog, seedStepCounts,
} from './data/catalog-2026-12-02-seed-audio-wan3-pixverse';
import { fakeSeedTx } from './data/fake-seed-tx';
import { runRehearsable } from './db/rehearsal';

async function main() {
  const { apply, db } = catalogSeedOptions(process.argv.slice(2));
  console.log(SEED_ID);
  if (db) {
    if (!process.env.DATABASE_URL) throw new Error('--db/--apply requires an explicit DATABASE_URL; no .env files are loaded.');
    const { default: postgres } = await import('postgres');
    const sql = postgres(process.env.DATABASE_URL, { max: 1 });
    try {
      const steps = await runRehearsable(sql, apply, tx => seedCatalog(tx as unknown as typeof sql, true));
      console.log(JSON.stringify(steps, null, 2));
      console.log(JSON.stringify(seedStepCounts(steps), null, 2));
      console.log(apply ? 'Applied.' : 'DB rehearsal: writes executed then ROLLBACK; nothing committed.');
    } finally { await sql.end(); }
  } else {
    const fixture = fakeSeedTx(offlineFixture());
    const before = structuredClone(fixture.data);
    const offlineSql = {
      async begin(_isolation: string, work: (tx: typeof fixture.tx) => Promise<unknown>) {
        try { return await work(fixture.tx); }
        catch (error) { Object.assign(fixture.data, structuredClone(before)); throw error; }
      },
    };
    const steps = await runRehearsable(offlineSql, false, tx => seedCatalog(tx, true));
    assert.deepEqual(fixture.data, before);
    assert.deepEqual(seedStepCounts(steps), OFFLINE_EXPECTED_COUNTS);
    console.log('OFFLINE fakeSeedTx rehearsal: simulated writes rolled back; no env/database connection or constraint validation. NOT a production dry-run.');
    console.log(JSON.stringify(seedStepCounts(steps), null, 2));
    console.log('Counts are synthetic fixture expectations, not measured production changes.');
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
