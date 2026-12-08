#!/usr/bin/env tsx
/**
 * Seed the Giky API image/video aggregator row.
 *
 * Ground truth: https://github.com/x2v-co/aiplans/issues/419
 * and GET https://gikyapi.com/api/catalog on 2026-12-08.
 * Rates stay per image or per second. Mainland access and payment methods
 * were not verified.
 *
 * Usage:
 *   npm run seed:giky -- --dry-run
 *   npm run seed:giky
 */
import { databaseSql } from './db/postgres-admin';

const DRY_RUN = process.argv.includes('--dry-run');

const PROVIDER = {
  name: 'Giky API',
  slug: 'giky',
  type: 'aggregator',
  region: 'global',
  access_from_china: null as boolean | null,
  website: 'https://gikyapi.com/',
  pricing_url: 'https://gikyapi.com/api/catalog',
  api_docs_url: 'https://gikyapi.com/docs/',
  currency: 'USD',
  priority: 2,
  notes: 'Image and video API aggregator. Native USD per-image and per-second rates come from the public catalog. They are not stored as token prices. access_from_china and payment methods are unknown.',
};

async function main() {
  console.log(`\n🌱 seed-giky-provider ${DRY_RUN ? '[DRY-RUN]' : '[APPLY]'}\n`);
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

main().then(() => process.exit(0)).catch(error => {
  console.error('💥 seed failed:', error);
  process.exit(1);
});
