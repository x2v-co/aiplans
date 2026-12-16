import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AI_VERTICAL_CATALOG } from './ai-vertical-catalog';
import { AuditedPricingFacts } from '../components/audited-catalog';
import { auditVerticalModelFields } from '../../scripts/data/catalog-audit-vertical';

test('RealTime shutdown is in the past on both Lyria pages without retiring the family or 3.5', () => {
  for (const slug of ['google-lyria', 'lyria-3-5']) {
    const item = AI_VERTICAL_CATALOG.find(row => row.slug === slug)!;
    assert.ok(['available', 'preview'].includes(item.status));
    assert.equal(item.shutdownDate, undefined);
    assert.equal(item.deprecatedAt, undefined);
    assert.doesNotMatch(item.notes!, /shuts down on 2026-12-15/i);
    assert.doesNotMatch(item.descriptionZh!, /将于 2026-12-15 下线/);
    assert.match(item.notes!, /was shut down on 2026-12-15/);
    assert.match(item.descriptionZh!, /已于 2026-12-15 下线/);
    assert.equal(item.lastVerified, '2026-12-16');
    assert.equal(item.verifiedAt, '2026-12-16');
    assert.match(auditVerticalModelFields(item).description, /lyria-realtime-exp.*2026-12-15/);
    assert.match(item.notes!, /no real-time replacement|no real-time replacement/i);
    for (const locale of ['zh', 'en']) {
      const html = renderToStaticMarkup(createElement(AuditedPricingFacts, { item, locale }));
      assert.match(html, /lyria-realtime-exp/);
      assert.match(html, /2026-12-15/);
      assert.match(html, /lyria-3-clip-preview/);
      assert.doesNotMatch(html, /将于 2026-12-15 下线|shuts down on 2026-12-15/i);
      assert.match(html, locale === 'zh' ? /已于 2026-12-15 下线/ : /was shut down on 2026-12-15/);
    }
  }
  assert.equal(AI_VERTICAL_CATALOG.find(row => row.slug === 'lyria-3-5')!.pricePerUnit, 0.08);
});
