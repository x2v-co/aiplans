#!/usr/bin/env tsx
/** Manual only; never part of deploy or seed-catalog.sh.
 * Default is an OFFLINE synthetic preview using fakeSeedTx (zero DB connections, no .env loaded).
 * --db rehearses inside a serializable transaction and rolls back with explicit DATABASE_URL.
 * --apply commits with explicit DATABASE_URL.
 */
import {
  offlineFixture,
  SEED_ID,
  seedVercelTokenPass20261219,
  tokenPass20261219SeedOptions,
} from './data/vercel-token-pass-2026-12-19';
import { fakeSeedTx } from './data/fake-seed-tx';
import { runRehearsable } from './db/rehearsal';

async function main() {
  const { apply, db } = tokenPass20261219SeedOptions(process.argv.slice(2));
  console.log(SEED_ID);
  if (!db) {
    const fixture = fakeSeedTx(offlineFixture());
    const result = await seedVercelTokenPass20261219(fixture.tx, false);
    console.log(JSON.stringify(result, null, 2));
    console.log('OFFLINE synthetic preview; no database connection or writes. NOT production dry-run.');
    return;
  }
  if (!process.env.DATABASE_URL) {
    throw new Error('Explicit DATABASE_URL required for --db/--apply; no .env loaded.');
  }
  const { default: postgres } = await import('postgres');
  const sql = postgres(process.env.DATABASE_URL, { max: 1 });
  try {
    const result = await runRehearsable(sql, apply, tx =>
      seedVercelTokenPass20261219(tx as unknown as typeof sql, true),
    );
    console.log(JSON.stringify(result, null, 2));
    console.log(apply ? 'Applied.' : 'DB rehearsal rolled back; nothing committed.');
  } finally {
    await sql.end();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
