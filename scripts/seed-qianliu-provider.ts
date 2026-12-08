#!/usr/bin/env tsx
/**
 * Seed the Qianliu API (千流 API) reseller provider row.
 *
 * Ground truth: https://github.com/x2v-co/aiplans/issues/420
 * and the public feed on 2026-12-08:
 *   https://raw.githubusercontent.com/xiaodilj-dev/qianliu-public-pricing/refs/heads/main/prices.json
 *
 * The website is the clean site URL. The issue's register link with `channel=`
 * is not stored. Mainland reachability and payment methods were not verified.
 *
 * Usage:
 *   npm run seed:qianliu -- --dry-run
 *   npm run seed:qianliu
 */
import { databaseSql } from './db/postgres-admin';

const DRY_RUN = process.argv.includes('--dry-run');

const PROVIDER = {
  name: '千流 API',
  slug: 'qianliu',
  type: 'reseller',
  region: 'china',
  access_from_china: null as boolean | null,
  website: 'https://www.plusapi.cn/',
  pricing_url: 'https://www.plusapi.cn/pricing',
  api_docs_url: 'https://www.plusapi.cn/customersupport',
  currency: 'USD',
  priority: 2,
  notes: 'Third-party API reseller (千流 API). USD per 1M token retail rates come from the public prices.json feed. Group names are preserved. The site URL has no referral channel parameter. access_from_china and payment methods are unknown.',
};

async function main() {
  console.log(`\n🌱 seed-qianliu-provider ${DRY_RUN ? '[DRY-RUN]' : '[APPLY]'}\n`);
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
