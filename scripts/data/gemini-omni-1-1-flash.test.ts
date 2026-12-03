import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogForKind } from '../../src/lib/ai-vertical-catalog';
import { parentSlugFor } from '../../src/lib/vertical-model-aliases';

const video = catalogForKind('video-model');
const row = video.find(item => item.slug === 'gemini-omni-1-1-flash')!;

test('Omni 1.1 retains its hyphenated identity and is deprecated with current 1.2 billing', () => {
  assert.equal(video.filter(item => item.slug === row.slug).length, 1);
  assert.ok(!video.some(item => item.slug === 'gemini-omni-1.1-flash'));
  assert.equal(row.status, 'deprecated');
  assert.equal(row.shutdownDate, '2026-12-03');
  assert.equal(row.replacementModel, 'gemini-omni-1.2-flash');
  assert.equal(row.deprecationSourceUrl, 'https://ai.google.dev/gemini-api/docs/deprecations');
  assert.equal(row.pricingConfidence, 'verified');
  assert.equal(row.pricePerUnit, 12);
  assert.equal(row.billingUnit, 'per_1m_tokens');
  assert.equal(row.pricingUnit, 'per_1m_tokens');
  assert.equal(row.videoTokensPerSecond, 5792);
  assert.equal(row.resolutionTier, '720p');
  assert.equal(row.pricePerUnit! * row.videoTokensPerSecond! / 1_000_000, 0.069504);
  assert.deepEqual(row.usageRates, [
    { priceKind: 'input_tokens', unit: 'per_1m_tokens', price: 1.5 },
    { priceKind: 'text_output_tokens', unit: 'per_1m_tokens', price: 9 },
    { priceKind: 'video_output_tokens', unit: 'per_1m_tokens', price: 12 },
  ]);
  assert.match(row.pricing, /\$1\.50\/1M input \(text \/ image \/ video\); \$12\.00\/1M video output; \$9\.00\/1M text output/);
  assert.doesNotMatch(row.pricing, /17\.50|0\.10/);
  for (const url of ['https://ai.google.dev/gemini-api/docs/pricing', row.deprecationSourceUrl,
    'https://ai.google.dev/gemini-api/docs/pricing#gemini-omni-1.2-flash']) {
    assert.ok(row.sourceUrls?.some(source => source.url === url));
  }
  assert.notEqual(parentSlugFor('video-model', row.slug!), 'gemini-omni-flash');
  assert.equal(row.lastVerified, '2026-12-03');
  assert.equal(row.verifiedAt, '2026-12-03');
});

test('updates the merged #334 note with present routing, billing and explicitly historical list prices', () => {
  assert.ok(row.notes?.includes('Effective December 3, 2026, the endpoint is automatically routing API requests to gemini-omni-1.2-flash'));
  assert.ok(row.notes?.includes('Effective December 3, 2026, all API requests to gemini-omni-1.1-flash automatically route to gemini-omni-1.2-flash and are billed at gemini-omni-1.2-flash rates.'));
  assert.match(row.notes!, /Released August 27, 2026; shutdown date December 3, 2026/);
  assert.match(row.notes!, /historical, pre-shutdown list prices.*video output \$17\.50.*approximately \$0\.10\/second.*not current billing/);
  assert.match(row.descriptionZh!, /当前官方 Standard.*视频 \$12\.00\/1M/);
  assert.match(row.descriptionZh!, /停用前历史标价.*视频输出 \$17\.50\/1M.*不是当前计费/);
  for (const note of [row.notes!, row.descriptionZh!]) {
    assert.doesNotMatch(note, /Listed 1\.1 prices are unchanged until that date|在此之前仍按上面列出的 1\.1 价格|will automatically route/);
    assert.match(note, /0\.069504/);
    assert.match(note, /0\.07/);
    assert.match(note, /2026-10-22/);
    assert.match(note, /gemini-omni-flash-preview/);
    assert.match(note, /Veo 3\.1/);
  }
  assert.match(row.notes!, /no free tier.*input and text output are billed separately/);
  assert.match(row.notes!, /Vertex AI pricing was not verified/);
  assert.match(row.descriptionZh!, /无免费档.*输入与文本输出另计.*Vertex AI 价格未核验/);
});
