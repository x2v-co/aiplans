#!/usr/bin/env tsx
/** Manual only. Default is an OFFLINE SELECT-only preview; --db rehearses and rolls back.
 * --apply requires an explicit DATABASE_URL and separate operator authorization. No env files loaded.
 */
import {
  geminiHeliumOfficialSeedOptions,
  PROVIDER_SLUG,
  seedGeminiHeliumOfficial as seed,
  SLUG,
} from './data/catalog-2026-12-19-gemini-helium-official';
import { fakeSeedTx } from './data/fake-seed-tx';
import { runRehearsable } from './db/rehearsal';

async function main() {
  const { apply, db } = geminiHeliumOfficialSeedOptions(process.argv.slice(2));
  if (!db) {
    const fixture = fakeSeedTx({
      providers: [
        { id: 1, slug: PROVIDER_SLUG, type: 'official' },
        { id: 2, slug: 'openrouter', type: 'aggregator' },
      ],
      models: [{ id: 10, slug: SLUG }],
      api_channel_prices: [
        {
          id: 20,
          model_id: 10,
          provider_id: 2,
          input_price_per_1m: 1.5,
          output_price_per_1m: 7.5,
          currency: 'USD',
          price_unit: 'per_1m_tokens',
        },
      ],
    });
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
  } finally {
    await sql.end();
  }
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
