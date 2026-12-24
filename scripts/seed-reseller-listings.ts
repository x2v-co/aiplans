// Preview by default, pass --apply to insert.
// Storefront quotes are single-item checkout totals observed 2026-12-24.
// Never refresh last_verified by rerunning this snapshot.

const shops = [
  {
    slug: 'shukaxingqiu', name: '数卡星球', url: 'https://www.16688.com.cn/shop/S833876',
    plans: [
      { key: 'chatgpt-plus', name: 'ChatGPT Plus', price: 118,
        terms: '官网正价直充渠道二。仅限无有效订阅、未使用试用或异常低价优惠的个人免费账号，不可叠加。' },
      { key: 'google-ai-pro', name: 'Google AI Pro', price: 117,
        terms: 'Gemini Google AI Pro 月卡，iOS 渠道。仅限无订阅账号。' },
    ],
  },
  {
    slug: 'aichuangxing', name: 'AI创星', url: 'https://www.16688.com.cn/shop/S229772',
    plans: [
      { key: 'chatgpt-plus', name: 'ChatGPT Plus', price: 115.84,
        terms: 'OpenAI Plus代充 → G|P|T Plus 1 个月会员。仅限未加入团队或组织的个人免费账号。单件标价 ¥117.68，活动减 ¥5，加手续费 ¥3.155，结算显示 ¥115.84。活动结束后价格可能变化。' },
    ],
  },
];

async function main() {
  if (!process.argv.includes('--apply')) {
    console.dir(shops, { depth: null });
    return;
  }
  const { databaseSql: sql } = await import('./db/postgres-admin');
  try {
    await sql.begin(async rawTx => {
      const tx = rawTx as unknown as typeof sql;
      for (const shop of shops) {
        await tx`INSERT INTO providers (name, slug, website, pricing_url, type, currency, region)
          VALUES (${shop.name}, ${shop.slug}, ${shop.url}, ${shop.url}, 'reseller', 'CNY', 'china')
          ON CONFLICT (slug) DO NOTHING`;
        const [provider] = await tx`SELECT id FROM providers WHERE slug = ${shop.slug}
          AND type = 'reseller' AND website = ${shop.url} FOR UPDATE`;
        if (!provider) throw new Error('Provider conflict: ' + shop.slug);
        for (const plan of shop.plans) {
          const slug = shop.slug + '-' + plan.key + '-topup';
          const notes = `第三方本人账号代充一个月。商家提供 30 天订阅质保，不保封号。${plan.terms} 2026-12-24 核对，未实购。 ${shop.url}`;
          await tx`INSERT INTO plans (provider_id, name, slug, pricing_model, price, price_unit,
            currency, is_official, source, last_verified, notes, plan_line, region)
            SELECT ${provider.id}, ${plan.name + ' · ' + shop.name + ' 代充'}, ${slug},
              'subscription', ${plan.price}, 'per_month', 'CNY', false, 'manual',
              '2026-12-24'::timestamp, ${notes}, ${slug}, 'china'
            WHERE NOT EXISTS (SELECT 1 FROM plans WHERE provider_id = ${provider.id} AND slug = ${slug})`;
        }
      }
    });
  } finally {
    await sql.end();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
