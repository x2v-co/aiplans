import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import zhMessages from '../../messages/zh.json';
import { ModelsCatalogGrid } from '../app/[locale]/models/models-catalog-grid';
import type { GroupedProduct } from './grouped-products';
import {
  buildModelsCatalogPayload,
  MODEL_FLAG_CHINA,
  MODEL_FLAG_GLOBAL,
} from './models-catalog-payload';
import {
  isCatalogDirectoryModelSlug,
  isMalformedOrJunkModelSlug,
} from './seo-index-policy';

function sampleProduct(index: number, overrides: Partial<GroupedProduct> = {}): GroupedProduct {
  const providerId = (index % 12) + 1;
  return {
    id: index + 1,
    name: `Sample Model ${index + 1}`,
    slug: `sample-model-${index + 1}`,
    provider_ids: [providerId],
    context_window: 128_000,
    benchmark_arena_elo: 1250 + (index % 80),
    benchmarks: [],
    released_at: '2026-10-01',
    created_at: '2026-10-01',
    providers: {
      id: providerId,
      name: `Provider ${providerId}`,
      slug: `provider-${providerId}`,
      logo: `/logos/provider-${providerId}.svg`,
      region: 'global',
    },
    modelCategory: 'text',
    baseName: `sample-model-${index + 1}`,
    versions: [
      {
        id: index * 10 + 1,
        model_id: index + 1,
        provider_id: providerId,
        input_price_per_1m: 1.0,
        output_price_per_1m: 4.0,
        cached_input_price_per_1m: 0.1,
        currency: 'USD',
        price_unit: 'per_1m_tokens',
        is_available: true,
        providers: {
          id: providerId,
          name: `Provider ${providerId}`,
          slug: `provider-${providerId}`,
          type: 'official',
          region: 'global',
          access_from_china: false,
        },
      },
      {
        id: index * 10 + 2,
        model_id: index + 1,
        provider_id: 99,
        input_price_per_1m: 0.8,
        output_price_per_1m: 3.2,
        cached_input_price_per_1m: null,
        currency: 'USD',
        price_unit: 'per_1m_tokens',
        is_available: true,
        providers: {
          id: 99,
          name: 'Aggregator',
          slug: 'aggregator',
          type: 'aggregator',
          region: 'china',
          access_from_china: true,
        },
      },
    ],
    hasChinaVersion: true,
    hasGlobalVersion: true,
    versionCounts: 2,
    variantTags: ['pro'],
    ...overrides,
  };
}

test('directory slug filters drop batch, router-alias, Gemini *link, glued, and duplicate slugs', () => {
  assert.equal(isMalformedOrJunkModelSlug('gemini-4-carbonlink'), true);
  assert.equal(isMalformedOrJunkModelSlug('gemini-3.5-flash-litelink'), true);
  assert.equal(isMalformedOrJunkModelSlug('glm-5glm-5.1'), true);
  assert.equal(isMalformedOrJunkModelSlug('gemini-4-carbon'), false);

  assert.equal(isCatalogDirectoryModelSlug('gemini-4-carbon'), true);
  assert.equal(isCatalogDirectoryModelSlug('deepseek-v4.1-flash'), true);
  assert.equal(isCatalogDirectoryModelSlug('openai-gpt-5-6-sol-batch'), false);
  assert.equal(isCatalogDirectoryModelSlug('~moonshotai-kimi-latest'), false);
  assert.equal(isCatalogDirectoryModelSlug('gemini-4-carbonlink'), false);
  assert.equal(isCatalogDirectoryModelSlug('glm-5glm-5.1'), false);

  // Duplicate rows drop when their canonical target is present (top-level or merged member),
  // but stay visible if the canonical target is absent from the loaded set.
  assert.equal(
    isCatalogDirectoryModelSlug('openai-gpt-5-4', new Set(['gpt-5.4', 'openai-gpt-5-4'])),
    false,
  );
  assert.equal(
    isCatalogDirectoryModelSlug('openai-gpt-4-1-mini', new Set(['openai-gpt-4-1-mini'])),
    true,
  );
  assert.equal(
    isCatalogDirectoryModelSlug('openai-gpt-4-1-mini', new Set(['gpt-4.1', 'gpt-4.1-mini', 'openai-gpt-4-1-mini'])),
    false,
  );
});

test('buildModelsCatalogPayload deduplicates providers, strips link tags, and keeps 450-model RSC+HTML under 550 KB', () => {
  const now = new Date('2026-12-17T00:00:00Z');
  const models = Array.from({ length: 450 }, (_, i) =>
    sampleProduct(i, i === 0 ? { variantTags: ['fast', 'carbonlink'] } : {}),
  );

  const payload = buildModelsCatalogPayload(models, 'zh', now);
  assert.equal(payload.providers.length, 12, '12 distinct providers stored once instead of 450 times');
  assert.equal(payload.items.length, 450);
  assert.deepEqual(payload.items[0].t, ['fast'], 'glued *link variant tag stripped');
  assert.equal(payload.items[0].f, MODEL_FLAG_GLOBAL | MODEL_FLAG_CHINA);
  assert.equal(payload.items[0].sv, '较官方低 20%');

  const wireBytes = Buffer.byteLength(JSON.stringify(payload), 'utf8');
  assert.ok(wireBytes < 90_000, `Expected compact wire payload < 90 KB, got ${wireBytes} B`);

  const html = renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: 'zh',
      messages: zhMessages,
      timeZone: 'UTC',
      children: createElement(ModelsCatalogGrid, { payload, locale: 'zh' }),
    }),
  );
  const htmlBytes = Buffer.byteLength(html, 'utf8');
  assert.ok(htmlBytes < 450_000, `Expected 450-card SSR HTML < 450 KB, got ${htmlBytes} B`);
  assert.ok(wireBytes + htmlBytes < 540_000, `Expected combined wire+HTML < 540 KB, got ${wireBytes + htmlBytes} B`);
  assert.ok(html.includes('href="/zh/models/sample-model-1"'), 'crawlable SSR anchor emitted');
  assert.ok(html.includes('较官方低 20%'));
});
