import assert from 'node:assert/strict';
import test from 'node:test';
import en from '../../messages/en.json';
import zh from '../../messages/zh.json';
import { catalogForKind } from './ai-vertical-catalog';

const GLOBAL_DOCS = 'https://kling.ai/document-api/pricing/base/video';
const CHINA_DOCS = 'https://klingai.com/document-api/pricing/base/video';
const PRICING_PAGE = 'https://kling.ai/dev/pricing';

const item = catalogForKind('video-model').find(entry => entry.slug === 'kling')!;

test('kling catalog entry preserves slug and verifies Kling 4.5 Preview, 4.0, 4.0 Flash, and 3.0 rates', () => {
  assert.ok(item);
  assert.equal(catalogForKind('video-model').filter(entry => entry.slug === 'kling').length, 1);
  assert.equal(item.slug, 'kling');
  assert.equal(item.kind, 'video-model');
  assert.equal(item.billingUnit, 'per_second');
  assert.equal(item.currency, 'USD');
  assert.equal(item.pricePerUnit, 0.049);
  assert.equal(item.pricePerUnitHigh, 0.549);
  assert.equal(item.lastVerified, '2026-12-19');
  assert.equal(item.verifiedAt, '2026-12-19');
  assert.deepEqual(item.inputModalities, ['text', 'image', 'video']);

  assert.deepEqual(item.usageRates, [
    { priceKind: 'kling-4.5-preview 480p (limited-time offer)', unit: 'second', price: 0.049 },
    { priceKind: 'kling-4.5-preview 480p (list)', unit: 'second', price: 0.066 },
    { priceKind: 'kling-4.5-preview 1080p (limited-time offer)', unit: 'second', price: 0.197 },
    { priceKind: 'kling-4.5-preview 1080p (list)', unit: 'second', price: 0.246 },
    { priceKind: 'kling-4.0 720p (no input video)', unit: 'second', price: 0.157 },
    { priceKind: 'kling-4.0 1080p (no input video)', unit: 'second', price: 0.235 },
    { priceKind: 'kling-4.0 4K (no input video)', unit: 'second', price: 0.549 },
    { priceKind: 'kling-4.0 720p (with input video)', unit: 'second', price: 0.094 },
    { priceKind: 'kling-4.0 1080p (with input video)', unit: 'second', price: 0.141 },
    { priceKind: 'kling-4.0 4K (with input video)', unit: 'second', price: 0.329 },
    { priceKind: 'kling-4.0-flash 720p (no input video)', unit: 'second', price: 0.094 },
    { priceKind: 'kling-4.0-flash 720p (with input video)', unit: 'second', price: 0.063 },
    { priceKind: 'kling-3.0 720p (no audio)', unit: 'second', price: 0.084 },
    { priceKind: 'kling-3.0 1080p (no audio)', unit: 'second', price: 0.112 },
    { priceKind: 'kling-3.0 4K (no audio)', unit: 'second', price: 0.42 },
    { priceKind: 'kling-3.0 720p (native audio)', unit: 'second', price: 0.126 },
    { priceKind: 'kling-3.0 1080p (native audio)', unit: 'second', price: 0.168 },
    { priceKind: 'kling-3.0-turbo 720p (audio)', unit: 'second', price: 0.112 },
    { priceKind: 'kling-3.0-turbo 1080p (audio)', unit: 'second', price: 0.14 },
  ]);

  assert.ok(!item.usageRates?.some(rate => /hdr/i.test(rate.priceKind)), 'HDR add-on must not be a standalone usageRates row');

  const urls = item.sourceUrls?.map(source => source.url) ?? [];
  assert.ok(urls.includes(GLOBAL_DOCS));
  assert.ok(urls.includes(CHINA_DOCS));
  assert.ok(urls.includes(PRICING_PAGE));
});

test('kling notes and descriptionZh document Global USD, China CNY, Draft Mode, input-video rule, HDR add-on, and 3.0/Omni', () => {
  assert.ok(item.notes);
  assert.ok(item.descriptionZh);

  for (const snippet of [
    '2026-12-19',
    'Draft Mode',
    '0.31 Units ($0.049/s)',
    '0.42 Units ($0.066/s)',
    '1.25 Units ($0.197/s)',
    '1.57 Units ($0.246/s)',
    '¥0.3/s',
    '¥1.2/s',
    'price × output × 2',
    'price × (input + output)',
    '+$0.047/s',
    '+$0.078/s',
    '+¥0.3/s',
    '+¥0.5/s',
    'Kling 4.0 Flash',
    'Kling 3.0 Omni',
  ]) {
    assert.ok(item.notes.includes(snippet), `notes missing: ${snippet}`);
  }

  for (const snippet of [
    '2026-12-19',
    'Draft Mode',
    '¥0.3/秒',
    '¥0.4/秒',
    '¥1.2/秒',
    '¥1.5/秒',
    '¥1.0/秒',
    '¥3.5/秒',
    'HDR',
    '+$0.047/秒',
    '+$0.078/秒',
    '+¥0.3/秒',
    '+¥0.5/秒',
    'Kling 4.0 Flash',
    'Kling 3.0 Omni',
  ]) {
    assert.ok(item.descriptionZh.includes(snippet), `descriptionZh missing: ${snippet}`);
  }
});

test('every kling usageRates priceKind has en and zh translations', () => {
  const enLabels = en.nonLlmModels as Record<string, string>;
  const zhLabels = zh.nonLlmModels as Record<string, string>;
  for (const rate of item.usageRates ?? []) {
    assert.equal(typeof enLabels[rate.priceKind], 'string', `missing en.json key: ${rate.priceKind}`);
    assert.ok(enLabels[rate.priceKind].trim().length > 0, `empty en.json key: ${rate.priceKind}`);
    assert.equal(typeof zhLabels[rate.priceKind], 'string', `missing zh.json key: ${rate.priceKind}`);
    assert.ok(zhLabels[rate.priceKind].trim().length > 0, `empty zh.json key: ${rate.priceKind}`);
  }
});
