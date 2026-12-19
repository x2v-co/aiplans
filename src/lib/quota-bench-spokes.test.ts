import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QUOTA_BENCH_SPOKES, QUOTA_BENCH_SPOKE_SLUGS, getQuotaBenchSpoke } from './quota-bench-spokes';
import { feeMultiple, QUOTA_LEADER_ROWS } from './quota-leaderboard';
import { STATIC_PATHS } from './sitemap-static-paths';
import { QuotaBenchResults } from '../components/quota-bench-results';

test('every quota-bench spoke is registered in sitemap and linked from leaderboard rows', () => {
  const staticPaths = new Set(STATIC_PATHS.map((p) => p.path));
  for (const spoke of QUOTA_BENCH_SPOKES) {
    assert.equal(getQuotaBenchSpoke(spoke.slug)?.slug, spoke.slug);
    assert.ok(staticPaths.has(`/quota-bench/${spoke.slug}`), `Missing /quota-bench/${spoke.slug} in STATIC_PATHS`);
    assert.ok(
      QUOTA_LEADER_ROWS.some((row) => row.anchor === `/quota-bench/${spoke.slug}`),
      `Expected leaderboard row linking to /quota-bench/${spoke.slug}`,
    );
  }
  assert.equal(QUOTA_BENCH_SPOKE_SLUGS.length, 5);
});

test('QuotaBenchResults single-record mode renders only the selected plan with details open', () => {
  const html = renderToStaticMarkup(createElement(QuotaBenchResults, { locale: 'en', recordId: 'codex-pro' }));
  assert.ok(html.includes('ChatGPT Pro 200 (Codex)'));
  assert.ok(!html.includes('Volcengine Coding Plan Pro'));
  assert.ok(!html.includes('Cursor Ultra (legacy)'));
  assert.match(html, /<details[^>]*open/);
});

test('spoke multipleLabel stays aligned with QUOTA_LEADER_ROWS monthly multiples', () => {
  const formatMultiple = (n: number) => `${n >= 10 ? Math.round(n) : n.toFixed(1)}×`;
  for (const spoke of QUOTA_BENCH_SPOKES) {
    const monthlyRows = QUOTA_LEADER_ROWS.filter(
      (row) => row.window === 'month' && row.anchor === `/quota-bench/${spoke.slug}`,
    );
    assert.ok(monthlyRows.length > 0, `Expected monthly leaderboard rows for ${spoke.slug}`);
    for (const row of monthlyRows) {
      const m = feeMultiple(row);
      assert.ok(m, `Expected fee multiple for ${row.id}`);
      const num = m.mid >= 10 ? String(Math.round(m.mid)) : m.mid.toFixed(1);
      assert.ok(
        spoke.multipleLabel.en.includes(num) || spoke.multipleLabel.en.includes(formatMultiple(m.mid)),
        `${spoke.slug} multipleLabel "${spoke.multipleLabel.en}" drifted from ${formatMultiple(m.mid)}`,
      );
    }
  }
});
