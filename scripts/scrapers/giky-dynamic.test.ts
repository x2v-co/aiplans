import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GIKY_MODEL_SLUGS,
  MIN_GIKY_MODELS,
  MIN_GIKY_ROWS,
  parseGikyPayload,
  scrapeGikyDynamic,
} from './giky-dynamic';

function price(partial: Record<string, unknown>) {
  return {
    revision: 4,
    amount: '0.142858',
    unit: 'second',
    resolution: '720p',
    duration: 5,
    operation: 'text-to-video',
    when: { generate_audio: false },
    ...partial,
  };
}

test('Giky keeps native units and price conditions, and skips models without a catalog row', () => {
  const parsed = parseGikyPayload({
    currency: 'USD',
    models: [
      {
        slug: 'wan-3-0', name: 'Wan 3.0', kind: 'video', generationAvailable: true,
        updatedAt: '2026-11-02T10:17:40.313Z',
        prices: [price({}), price({ operation: 'image-to-video', amount: '0.200000' })],
      },
      {
        slug: 'gpt-image-2', name: 'GPT Image 2', kind: 'image', generationAvailable: true,
        updatedAt: '2026-11-02T10:17:41.335Z',
        prices: [price({
          unit: 'image', amount: '0.013572', resolution: '1K', duration: 0,
          operation: 'text-to-image', when: { quality: 'low' }, revision: 2,
        })],
      },
      {
        slug: 'kling-4-0', name: 'Kling 4.0', kind: 'video', generationAvailable: true,
        prices: [price({})],
      },
      {
        slug: 'grok-video-2-0', name: 'Grok Video 2.0', kind: 'video', generationAvailable: false,
        prices: [],
      },
    ],
  });
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.modelCount, 2);
  const video = parsed.usagePrices.find(row => row.modelSlug === 'wan-video' && row.priceKind.includes('text-to-video'))!;
  assert.equal(video.unit, 'second');
  assert.equal(video.price, 0.142858);
  assert.equal(video.currency, 'USD');
  assert.equal(video.constraints?.resolution, '720p');
  assert.equal(video.constraints?.duration, 5);
  assert.equal(video.constraints?.revision, 4);
  assert.deepEqual(video.constraints?.when, { generate_audio: false });
  assert.match(String(video.constraints?.note), /revision 4/);
  assert.match(String(video.constraints?.note), /2026-11-02T10:17:40.313Z/);
  assert.doesNotMatch(String(video.constraints?.note), /token|最低价|saving/i);
  const image = parsed.usagePrices.find(row => row.modelSlug === 'gpt-image-2')!;
  assert.equal(image.unit, 'image');
  assert.equal(image.price, 0.013572);
  assert.equal(image.priceKind, 'text-to-image 1K quality=low');
  assert.ok(parsed.skipped.some(reason => reason.startsWith('kling-4-0')));
  assert.equal(parsed.usagePrices.some(row => 'inputPricePer1M' in row), false);
});

test('Giky rejects a non-USD catalog and a duplicate configuration', () => {
  assert.throws(() => parseGikyPayload({ currency: 'CNY', models: [] }), /expected USD/);
  const parsed = parseGikyPayload({
    currency: 'USD',
    models: [{
      slug: 'wan-3-0', name: 'Wan 3.0', kind: 'video', generationAvailable: true, prices: [
        price({ amount: '0.10' }),
        price({ amount: '0.20' }),
      ],
    }],
  });
  assert.equal(parsed.usagePrices.length, 1);
  assert.match(parsed.errors[0], /duplicate price/);
});

test('Giky scrape fails under the rate floor and succeeds for the mapped catalog', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json({
    currency: 'USD',
    models: [{
      slug: 'wan-3-0', name: 'Wan 3.0', kind: 'video', generationAvailable: true, prices: [price({})],
    }],
  });
  try {
    const small = await scrapeGikyDynamic();
    assert.equal(small.success, false);
    assert.equal(small.prices.length, 0);
    assert.match(small.errors?.[0] ?? '', new RegExp(`minimum ${MIN_GIKY_MODELS} models and ${MIN_GIKY_ROWS} rates`));
  } finally {
    globalThis.fetch = original;
  }

  globalThis.fetch = async () => Response.json({
    currency: 'USD',
    models: Object.keys(GIKY_MODEL_SLUGS).map(slug => ({
      slug,
      name: slug,
      kind: slug.startsWith('gpt') || slug.startsWith('nano') || slug.startsWith('seedream') ? 'image' : 'video',
      generationAvailable: true,
      updatedAt: '2026-12-08T00:00:00.000Z',
      prices: Array.from({ length: 30 }, (_, index) => price({
        unit: slug.startsWith('wan') || slug.startsWith('veo') || slug.startsWith('minimax') ? 'second' : 'image',
        duration: slug.startsWith('wan') || slug.startsWith('veo') || slug.startsWith('minimax') ? index + 1 : 0,
        resolution: slug.startsWith('wan') || slug.startsWith('veo') || slug.startsWith('minimax') ? '720p' : `${index}K`,
        operation: 'text-to-video',
        amount: (0.01 * (index + 1)).toFixed(6),
        when: {},
      })),
    })),
  });
  try {
    const full = await scrapeGikyDynamic();
    assert.equal(full.success, true, full.errors?.join('\n'));
    assert.equal(full.prices.length, 0);
    assert.ok((full.usagePrices?.length ?? 0) >= MIN_GIKY_ROWS);
    assert.ok(full.usagePrices!.every(row => row.currency === 'USD' && (row.unit === 'image' || row.unit === 'second')));
  } finally {
    globalThis.fetch = original;
  }
});

test('music additions stay out of visual rates without hiding schema changes', () => {
  const mapped = Object.keys(GIKY_MODEL_SLUGS)[0];
  const parsed = parseGikyPayload({ currency: 'USD', models: [
    ...['suno', 'udio'].map(slug => ({ slug, kind: 'music', generationAvailable: true, prices: [{ unit: 'audio' }] })),
    { slug: mapped, kind: 'music' },
    { slug: 'unknown', kind: 'other' },
  ] });
  assert.deepEqual(parsed.skipped.map(s => s.split(':')[0]), ['suno', 'udio']);
  assert.deepEqual(parsed.errors, [`${mapped}: unexpected kind music`, 'unknown: unexpected kind other']);
  assert.equal(parsed.usagePrices.length, 0);
});
