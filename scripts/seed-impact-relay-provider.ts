#!/usr/bin/env tsx
/**
 * Seed the Impact Relay aggregator provider row.
 *
 * The scrape pipeline resolves the channel by slug (see DYNAMIC_CHANNEL_PROVIDERS
 * in scripts/index-dynamic.ts). Idempotent: matches on slug, updates metadata.
 *
 * Ground truth: https://github.com/x2v-co/aiplans/issues/417
 * and GET https://api.impact-relay.com/v1/models on 2026-12-08.
 * Payment methods and mainland reachability were not verified, so they stay unset.
 *
 * Usage:
 *   npm run seed:impact-relay -- --dry-run
 *   npm run seed:impact-relay
 */
import { databaseSql } from './db/postgres-admin';

const DRY_RUN = process.argv.includes('--dry-run');

const PROVIDER = {
  name: 'Impact Relay',
  slug: 'impact-relay',
  // Public multi-model gateway. Submission #417 calls it an aggregator;
  // it does not create producer model rows.
  type: 'aggregator',
  region: 'global',
  access_from_china: null as boolean | null,
  website: 'https://impact-relay.com',
  pricing_url: 'https://impact-relay.com/models',
  api_docs_url: 'https://impact-relay.com/llms.txt',
  currency: 'USD',
  priority: 2,
  notes: 'OpenAI-compatible multi-model aggregator. USD per 1M token rates come from the public GET https://api.impact-relay.com/v1/models catalog. One self-service group. access_from_china and payment methods are unknown.',
};

async function main() {
  console.log(`\n🌱 seed-impact-relay-provider ${DRY_RUN ? '[DRY-RUN]' : '[APPLY]'}\n`);

  const existing = await databaseSql<{ id: number }[]>`
    SELECT id FROM providers WHERE slug = ${PROVIDER.slug}
  `;

  if (existing.length > 0) {
    const id = existing[0].id;
    console.log(`  ℹ️  provider ${PROVIDER.slug} already exists as id=${id}, updating metadata`);
    if (!DRY_RUN) {
      await databaseSql`
        UPDATE providers SET
          name = ${PROVIDER.name},
          type = ${PROVIDER.type},
          region = ${PROVIDER.region},
          access_from_china = ${PROVIDER.access_from_china},
          website = ${PROVIDER.website},
          pricing_url = ${PROVIDER.pricing_url},
          api_docs_url = ${PROVIDER.api_docs_url},
          currency = ${PROVIDER.currency},
          priority = ${PROVIDER.priority},
          notes = ${PROVIDER.notes},
          updated_at = now()
        WHERE slug = ${PROVIDER.slug}
      `;
    }
    console.log(`  ✓ id=${id}`);
    return;
  }

  console.log(`  ➕ inserting provider ${PROVIDER.slug}`);
  if (DRY_RUN) {
    console.log('  (dry-run — no writes)');
    return;
  }

  const inserted = await databaseSql<{ id: number }[]>`
    INSERT INTO providers (
      name, slug, type, region, access_from_china,
      website, pricing_url, api_docs_url, currency, priority, notes
    ) VALUES (
      ${PROVIDER.name}, ${PROVIDER.slug}, ${PROVIDER.type}, ${PROVIDER.region},
      ${PROVIDER.access_from_china}, ${PROVIDER.website}, ${PROVIDER.pricing_url},
      ${PROVIDER.api_docs_url}, ${PROVIDER.currency}, ${PROVIDER.priority}, ${PROVIDER.notes}
    )
    RETURNING id
  `;
  console.log(`  ✓ created provider ${PROVIDER.slug} with id=${inserted[0].id}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('💥 seed failed:', error);
    process.exit(1);
  });
