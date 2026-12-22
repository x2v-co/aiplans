import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogForKind, type AiCatalogItem } from './ai-vertical-catalog';
import { expandVideoRows, sortVideoRows, videoOutputQuote, videoPriceForDisplay } from './video-output-sort';

const items = catalogForKind('video-model');
const omni = items.find(i => i.slug === 'gemini-omni-1-1-flash')!;
const seedance = items.find(i => i.slug === 'seedance')!;
const quote = (changes: Partial<AiCatalogItem>) => videoOutputQuote({ ...omni, ...changes });

test('selects video output even when text output and input are cheaper', () => {
  assert.equal(quote({ pricePerUnit: 9 })?.low, 17.5);
  assert.equal(quote({ usageRates: omni.usageRates!.filter(r => r.priceKind !== 'video_output_tokens') }), null);
  assert.equal(quote({ priceStatus: 'needs-verification' }), null);
  assert.equal(quote({ currency: undefined }), null);
  assert.deepEqual(videoOutputQuote(seedance), { currency: 'CNY', low: 46, high: 51 });
});

test('other units, unverified amounts and non-video output are not comparable', () => {
  for (const patch of [
    { billingUnit: 'per_second' }, { outputModalities: ['text'] }, { pricePerUnit: null },
    { pricePerUnit: NaN }, { pricePerUnit: -1 }, { priceStatus: 'not-public' },
  ] as Partial<AiCatalogItem>[]) assert.equal(videoOutputQuote({ ...seedance, ...patch }), null);
});

test('sorts within currencies by minimum, retaining ties and unpriced rows in both directions', () => {
  const rows = [null, quote({}), videoOutputQuote(seedance), null, quote({}),
    videoOutputQuote(items.find(i => i.slug === 'gemini-omni-1-2-flash')!),
    videoOutputQuote({ ...seedance, pricePerUnit: 47, pricePerUnitHigh: 48 }),
  ].map((quote, id) => ({ quote, id }));
  assert.deepEqual(sortVideoRows(rows, 'asc').map(r => r.id), [2, 6, 5, 1, 4, 0, 3]);
  assert.deepEqual(sortVideoRows(rows, 'desc').map(r => r.id), [6, 2, 1, 4, 5, 0, 3]);
  assert.deepEqual(sortVideoRows(rows, 'default').map(r => r.id), [0, 1, 2, 3, 4, 5, 6]);
});

test('dated video rates include both boundary days and never restore an inactive headline', () => {
  const rate = {priceKind: 'video_output_tokens', unit: 'per_1m_tokens', price: 12};
  const item = { ...omni, pricePerUnit: 12, pricePerUnitHigh: 99, usageRates: [
    { ...rate, price: 1, validThrough: '2026-11-30' },
    { ...rate, validFrom: '2026-12-01', validThrough: '2026-12-31' },
    { ...rate, price: 99, validFrom: '2027-01-01' },
    { ...rate, price: 2, validFrom: '2026-02-30' },
  ] };
  for (const day of ['2026-12-01','2026-12-31']) {
    const current = videoOutputQuote(item, day);
    assert.equal(current?.low, 12);
    assert.equal(videoPriceForDisplay(item, current).pricePerUnitHigh, undefined);
  }
  assert.equal(videoOutputQuote(item, '2027-01-01')?.low, 99);
  const expired = { ...item, usageRates: [item.usageRates[0]] };
  const current = videoOutputQuote(expired, '2026-12-01');
  assert.equal(current, null);
  assert.equal(videoPriceForDisplay(expired, current).priceStatus, 'needs-verification');
  assert.equal(videoPriceForDisplay(expired, current).pricePerUnit, null);
});

test('each currency sorts independently and restoring default collapses the model', () => {
  const rows = [
    { id: 'mixed', content: 'both', quote: null, variants: [
      { content: 'yuan', quote: { currency: 'CNY', low: 88 } },
      { content: 'dollars', quote: { currency: 'USD', low: 12 } },
    ] },
    { id: 'seconds', content: 'other', quote: null },
    { id: 'us', content: 'us', quote: { currency: 'USD', low: 15 } },
    { id: 'cn', content: 'cn', quote: { currency: 'CNY', low: 50 } },
  ];
  assert.deepEqual(expandVideoRows(rows, 'asc').map(r => r.id), ['cn','mixed:CNY','mixed:USD','us','seconds']);
  assert.deepEqual(expandVideoRows(rows, 'desc').map(r => r.id), ['mixed:CNY','cn','us','mixed:USD','seconds']);
  assert.deepEqual(expandVideoRows(rows, 'default').map(r => r.content), ['both','other','us','cn']);
});

test('video output sorting ends on the published UTC shutdown day', () => {
  const item = { ...omni, shutdownDate: '2027-01-01' };
  assert.equal(videoOutputQuote(item, '2026-12-31')?.low, 17.5);
  assert.equal(videoOutputQuote(item, '2027-01-01'), null);
  assert.equal(videoOutputQuote({ ...omni, status: 'discontinued' }), null);
});
