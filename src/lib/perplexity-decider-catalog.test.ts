import assert from 'node:assert/strict';
import test from 'node:test';
import { AI_VERTICAL_CATALOG, catalogForKind } from './ai-vertical-catalog';
import {
  DECIDER_SOURCE,
  PERPLEXITY_DECIDER_CATALOG,
  PPLX_DECISIONS_CHANGELOG,
  PPLX_DECISIONS_DOCS,
} from './perplexity-decider-catalog';

test('Perplexity Decider V1.2 Flash is marked deprecated with 2026-12-28 sunset and migration details', () => {
  const flash = PERPLEXITY_DECIDER_CATALOG.find(item => item.slug === 'perplexity-pplx-decider-flash-v1-2');
  assert.ok(flash, 'perplexity-pplx-decider-flash-v1-2 must exist in PERPLEXITY_DECIDER_CATALOG');

  assert.equal(flash.status, 'deprecated');
  assert.equal(flash.shutdownDate, '2026-12-28');
  assert.equal(flash.replacementModel, 'perplexity-pplx-decider-flash-v1-3');
  assert.equal(flash.deprecationSourceUrl, PPLX_DECISIONS_CHANGELOG);
  assert.equal(flash.lastVerified, '2026-12-18');
  assert.equal(flash.verifiedAt, '2026-12-18');
  assert.equal(flash.inputPricePer1M, 0.01);
  assert.equal(flash.outputPricePer1M, 0);
  assert.equal(flash.pricingChannel, 'Vercel AI Gateway');

  assert.match(flash.notes ?? '', /Deprecated/i);
  assert.match(flash.notes ?? '', /2026-12-28/);
  assert.match(flash.notes ?? '', /pplx-decider-flash-v1\.3/);
  assert.match(flash.notes ?? '', /pplx-decider-flash-latest/);
  assert.match(flash.notes ?? '', /\$0\.01\/M/);
  assert.match(flash.notes ?? '', /pplx-decider-v1\.2/);
  assert.match(flash.notes ?? '', /Vercel AI Gateway/);

  assert.ok(flash.descriptionZh, 'descriptionZh must be populated');
  assert.match(flash.descriptionZh, /已弃用/);
  assert.match(flash.descriptionZh, /2026-12-28/);
  assert.match(flash.descriptionZh, /pplx-decider-flash-v1\.3/);
  assert.match(flash.descriptionZh, /pplx-decider-flash-latest/);
  assert.match(flash.descriptionZh, /\$0\.01\/M/);
  assert.match(flash.descriptionZh, /pplx-decider-v1\.2/);
  assert.match(flash.descriptionZh, /Vercel AI Gateway/);

  const urls = flash.sourceUrls?.map(source => source.url) ?? [];
  assert.ok(urls.includes(DECIDER_SOURCE), 'must retain Vercel AI Gateway announcement URL');
  assert.ok(urls.includes(PPLX_DECISIONS_DOCS), 'must include Perplexity Decisions docs URL');
  assert.ok(urls.includes(PPLX_DECISIONS_CHANGELOG), 'must include Perplexity changelog URL');
});

test('Perplexity Decider V1.2 27B stays available without a shutdown date', () => {
  const full = PERPLEXITY_DECIDER_CATALOG.find(item => item.slug === 'perplexity-pplx-decider-v1-2');
  assert.ok(full, 'perplexity-pplx-decider-v1-2 must exist in PERPLEXITY_DECIDER_CATALOG');

  assert.equal(full.status, 'available');
  assert.equal(full.shutdownDate, undefined);
  assert.equal(full.replacementModel, undefined);
  assert.equal(full.inputPricePer1M, 0.02);
  assert.equal(full.outputPricePer1M, 0);
});

test('AI_VERTICAL_CATALOG and decision-model catalog expose both v1.2 entries and v1.3 flash replacement', () => {
  const catalogSlugs = new Set(AI_VERTICAL_CATALOG.map(item => item.slug));
  const decisionSlugs = new Set(catalogForKind('decision-model').map(item => item.slug));

  for (const slug of [
    'perplexity-pplx-decider-v1-2',
    'perplexity-pplx-decider-flash-v1-2',
    'perplexity-pplx-decider-flash-v1-3',
  ]) {
    assert.ok(catalogSlugs.has(slug), `${slug} must exist in AI_VERTICAL_CATALOG`);
    assert.ok(decisionSlugs.has(slug), `${slug} must exist in decision-model catalog`);
  }

  const catalogFlash = AI_VERTICAL_CATALOG.find(item => item.slug === 'perplexity-pplx-decider-flash-v1-2')!;
  const catalogFull = AI_VERTICAL_CATALOG.find(item => item.slug === 'perplexity-pplx-decider-v1-2')!;
  assert.equal(catalogFlash.status, 'deprecated');
  assert.equal(catalogFlash.shutdownDate, '2026-12-28');
  assert.equal(catalogFlash.replacementModel, 'perplexity-pplx-decider-flash-v1-3');
  assert.equal(catalogFull.status, 'available');
  assert.equal(catalogFull.shutdownDate, undefined);
});
