#!/usr/bin/env tsx
/** Manual only. Default is an OFFLINE SELECT-only preview; --db rehearses and rolls back.
 * --apply requires an explicit DATABASE_URL and separate operator authorization. No env files loaded.
 */
import type { Sql } from 'postgres';
import { seedCatalogAudit } from './data/catalog-audit-seed';
const seed = (tx: Sql, apply = false) => seedCatalogAudit(tx, apply, new Set(['subq-snap']));
import { fakeSeedTx } from './data/fake-seed-tx';
import { runRehearsable } from './db/rehearsal';

async function main() {
  const args = process.argv.slice(2);
  if (args.some(arg => !['--dry-run', '--db', '--apply'].includes(arg)) || (args.includes('--apply') && args.includes('--dry-run'))) throw new Error('Usage: [--dry-run | --apply] [--db]');
  const apply = args.includes('--apply');
  if (!apply && !args.includes('--db')) {
    const fixture = fakeSeedTx({ providers: [{ id: 1, slug: 'subq', name: 'SubQ', type: 'official' }], models: [{ id: 10, slug: 'subq-snap', name: 'SubQ Snap', type: 'llm', model_category: 'decision', provider_ids: [1] }], api_channel_prices: [{ id: 20, model_id: 10, provider_id: 1, input_price_per_1m: 0.05, output_price_per_1m: 0 }] });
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
