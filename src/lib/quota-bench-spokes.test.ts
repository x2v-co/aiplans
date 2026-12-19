import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QUOTA_BENCH_SPOKES, QUOTA_BENCH_SPOKE_SLUGS, getQuotaBenchSpoke } from './quota-bench-spokes';
import { QUOTA_LEADER_ROWS } from './quota-leaderboard';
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
