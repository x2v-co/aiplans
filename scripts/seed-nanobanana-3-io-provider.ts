#!/usr/bin/env tsx
// Issue #546: independent third-party storefront; never attach these prices to Google.
// Preview is offline by default. Only --apply loads the database client.
import { pathToFileURL } from 'node:url';
import type { Sql } from 'postgres';

export const PROVIDER = {
  slug: 'nanobanana-3-io',
  name: 'nanobanana-3.io（第三方 Nano Banana 3 图像站）',
  website: 'https://nanobanana-3.io/',
  pricing_url: 'https://nanobanana-3.io/',
  type: 'reseller',
  currency: 'USD',
  region: 'global',
  description: '第三方积分制图像网站，非 Google 官方渠道，站点未声明与 Google 的授权关系；按积分收费。',
} as const;

const CREDIT_NOTES = '积分消耗：1K = 5 积分，2K = 6，4K = 12，8K = 35，每张参考图 +1 积分；失败或被内容检查拦截的生成自动退还积分。Google 登录送 15 积分（约 3 张 1K）。';
const SOURCE_NOTES = '第三方站点 nanobanana-3.io 自有积分价格，不是 Google 官方 API 价格；2026-12-28 核对首页 https://nanobanana-3.io/ 价格区；未购买。';

function plan(
  key: string, name: string, price: number, credits: number,
  period: 'total' | 'month', billingNote: string, priceYearlyMonthly: number | null = null,
) {
  const slug = `${PROVIDER.slug}-${key}`;
  return {
    provider_slug: PROVIDER.slug,
    slug,
    name: `${name} · nanobanana-3.io（第三方）`,
    pricing_model: period === 'total' ? 'token_pack' : 'subscription',
    price,
    annual_price: priceYearlyMonthly === null ? null : price,
    price_yearly_monthly: priceYearlyMonthly,
    price_unit: priceYearlyMonthly !== null ? 'per_year' : period === 'total' ? 'one_time' : 'per_month',
    currency: PROVIDER.currency,
    region: PROVIDER.region,
    is_official: false,
    source: 'manual',
    plan_kind: 'creative',
    plan_category: 'creative',
    plan_line: slug,
    included_usage_unit: 'credit',
    included_usage_amount: credits,
    quotas: [{ amount: credits, unit: 'credit', period, note: billingNote }],
    // Fixed evidence snapshot: reruns must never refresh this date.
    last_verified: '2026-12-28',
    notes: [billingNote, CREDIT_NOTES, SOURCE_NOTES].join('\n'),
  };
}

export const PLANS = [
  plan('trial-pack', 'Trial Pack', 9.90, 100, 'total',
    '$9.90 一次性，100 积分，不过期，约 20 张 1K。'),
  plan('creator-pack', 'Creator Pack', 199.90, 4900, 'total',
    '$199.90 一次性，4,900 积分，不过期，约 980 张 1K。'),
  plan('studio-pack', 'Studio Pack', 499.90, 19900, 'total',
    '$499.90 一次性，19,900 积分，不过期，约 3,980 张 1K。'),
  plan('starter-monthly', 'Starter（月付）', 29.90, 800, 'month',
    '$29.90/月，每月 800 积分，约 160 张 1K。'),
  plan('standard-monthly', 'Standard（月付）', 49.90, 1800, 'month',
    '$49.90/月，每月 1,800 积分，约 360 张 1K。'),
  plan('premium-monthly', 'Premium（月付）', 99.90, 4000, 'month',
    '$99.90/月，每月 4,000 积分，约 800 张 1K。'),
  plan('starter-yearly', 'Starter（年付）', 100, 200, 'month',
    '页面显示 $8.33/mo，每年一次性支付 $100，每月只有 200 积分（约 40 张 1K）；与月付 Starter 的每月 800 积分不同，不应当作月付 Starter 的折扣。', 8.33),
  plan('standard-yearly', 'Standard（年付）', 360, 1800, 'month',
    '页面显示 $30/mo（原 $49.90），每年一次性支付 $360，每月 1,800 积分（约 360 张 1K）。', 30),
  plan('premium-yearly', 'Premium（年付）', 599, 4000, 'month',
    '页面显示 $49.92/mo（原 $99.90），每年一次性支付 $599，每月 4,000 积分（约 800 张 1K）。', 49.92),
];

// The caller supplies the client so transaction/conflict behavior can be tested offline.
export async function insertListing(sql: Sql) {
  await sql.begin(async rawTx => {
    const tx = rawTx as unknown as typeof sql;
    await tx`INSERT INTO providers (name, slug, website, pricing_url, type, currency, region, description)
      VALUES (${PROVIDER.name}, ${PROVIDER.slug}, ${PROVIDER.website}, ${PROVIDER.pricing_url},
        ${PROVIDER.type}, ${PROVIDER.currency}, ${PROVIDER.region}, ${PROVIDER.description})
      ON CONFLICT (slug) DO NOTHING`;
    const [provider] = await tx`SELECT id FROM providers WHERE slug = ${PROVIDER.slug}
      AND type = ${PROVIDER.type} AND website = ${PROVIDER.website} FOR UPDATE`;
    if (!provider) throw new Error(`Provider conflict: ${PROVIDER.slug} must be a reseller with website ${PROVIDER.website}`);

    for (const entry of PLANS) {
      await tx`INSERT INTO plans (provider_id, name, slug, pricing_model, price, annual_price, price_yearly_monthly,
        price_unit, currency, region, is_official, source, plan_kind, plan_category, plan_line,
        included_usage_unit, included_usage_amount, quotas, last_verified, notes)
        SELECT ${provider.id}, ${entry.name}, ${entry.slug}, ${entry.pricing_model}, ${entry.price},
          ${entry.annual_price}, ${entry.price_yearly_monthly}, ${entry.price_unit}, ${entry.currency}, ${entry.region},
          ${entry.is_official}, ${entry.source}, ${entry.plan_kind}, ${entry.plan_category},
          ${entry.plan_line}, ${entry.included_usage_unit}, ${entry.included_usage_amount},
          ${JSON.stringify(entry.quotas)}::jsonb, ${entry.last_verified}::timestamp, ${entry.notes}
        WHERE NOT EXISTS (SELECT 1 FROM plans WHERE provider_id = ${provider.id} AND slug = ${entry.slug})
        ON CONFLICT DO NOTHING`;
    }
  });
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || args.some(arg => !['--apply', '--dry-run'].includes(arg))) {
    throw new Error('Usage: tsx scripts/seed-nanobanana-3-io-provider.ts [--dry-run | --apply]');
  }
  if (!args.includes('--apply')) {
    console.log(JSON.stringify({ mode: 'dry-run', provider: PROVIDER, plans: PLANS }, null, 2));
    return;
  }
  const { databaseSql: sql } = await import('./db/postgres-admin');
  try {
    await insertListing(sql);
  } finally {
    await sql.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
