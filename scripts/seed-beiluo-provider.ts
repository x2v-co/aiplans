#!/usr/bin/env tsx
/**
 * Seed the 北洛API / Beiluo API reseller provider row.
 *
 * Ground truth: https://github.com/x2v-co/aiplans/issues/381
 * and GET https://beiluoxi.xyz/api/provider/pricing on 2026-12-08.
 * Prices stay in CNY. Mainland reachability and payment methods were not verified.
 *
 * Usage:
 *   npm run seed:beiluo -- --dry-run
 *   npm run seed:beiluo
 */
import { databaseSql } from './db/postgres-admin';

const DRY_RUN = process.argv.includes('--dry-run');

const PROVIDER = {
  name: '北洛API',
  slug: 'beiluo',
  type: 'reseller',
  region: 'china',
  access_from_china: null as boolean | null,
  website: 'https://beiluoxi.xyz',
  pricing_url: 'https://beiluoxi.xyz/api/provider/pricing',
  api_docs_url: 'https://beiluoxi.xyz/help/_full.html',
  currency: 'CNY',
  priority: 2,
  notes: 'Third-party API reseller (北洛API). CNY per 1M token rates come from the public pricing JSON. Distill/crack, key-account, and image groups are not published. access_from_china and payment methods are unknown.',
};

async function main() {
  console.log(`\n🌱 seed-beiluo-provider ${DRY_RUN ? '[DRY-RUN]' : '[APPLY]'}\n`);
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
