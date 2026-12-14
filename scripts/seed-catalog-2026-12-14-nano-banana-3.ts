#!/usr/bin/env tsx
/** Manual only. Default is an OFFLINE SELECT-only preview; --db rehearses and rolls back.
 * --apply requires an explicit DATABASE_URL and separate operator authorization. No env files loaded.
 */
import { seedNanoBanana3 as seed } from './data/non-llm-seed';
import { fakeSeedTx } from './data/fake-seed-tx';
import { runRehearsable } from './db/rehearsal';

async function main() {
  const args = process.argv.slice(2);
  if (args.some(arg => !['--dry-run', '--db', '--apply'].includes(arg)) || (args.includes('--apply') && args.includes('--dry-run'))) throw new Error('Usage: [--dry-run | --apply] [--db]');
  const apply = args.includes('--apply');
  if (!apply && !args.includes('--db')) {
    const fixture = fakeSeedTx({ providers: [{ id: 1, slug: 'google', name: 'Google', type: 'producer' }], models: [{ id: 10, slug: 'gemini-nano-banana-3', name: 'Nano Banana 3', type: 'llm', description: 'Generic LLM' }] });
    console.log(JSON.stringify(await seed(fixture.tx), null, 2));
    console.log('OFFLINE synthetic preview; no database connection or writes. NOT production dry-run.');
    return;
  }
  if (!process.env.DATABASE_URL) throw new Error('Explicit DATABASE_URL required; no .env loaded.');
  const { default: postgres } = await import('postgres');
  const sql = postgres(process.env.DATABASE_URL, { max: 1 });
  try {
    console.log(JSON.stringify(await runRehearsable(sql, apply, tx => seed(tx as unknown as typeof sql, true)), null, 2));
    console.log(apply ? 'Applied.' : 'DB rehearsal rolled back; nothing committed.');
  } finally { await sql.end(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
