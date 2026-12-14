#!/usr/bin/env tsx
/** Manual only. Default is an OFFLINE SELECT-only preview; --db rehearses and rolls back.
 * --apply requires an explicit DATABASE_URL and separate operator authorization. No env files loaded.
 */
import { seedEvening as seed } from './data/catalog-2026-12-14-evening-cloudflare';
import { SEED_MODELS, SEED_PROVIDERS } from '../src/lib/evening-cloudflare-2026-12-14';
import { fakeSeedTx } from './data/fake-seed-tx';
import { runRehearsable } from './db/rehearsal';

async function main() {
  const args = process.argv.slice(2);
  if (args.some(arg => !['--dry-run', '--db', '--apply'].includes(arg)) || (args.includes('--apply') && args.includes('--dry-run'))) throw new Error('Usage: [--dry-run | --apply] [--db]');
  const apply = args.includes('--apply');
  if (!apply && !args.includes('--db')) {
    const fixture = fakeSeedTx({ model_offical: [], providers: SEED_PROVIDERS.filter(p => !p.create).map((p, i) => ({ id: i + 1, slug: p.slug, name: p.name, type: 'official' })), models: SEED_MODELS.filter(s => s.existing).map(s => ({ id: 50, slug: s.slug, name: s.name, provider_ids: [SEED_PROVIDERS.findIndex(p => p.slug === s.owner) + 1] })) });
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
