import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AI_VERTICAL_CATALOG } from '@/lib/ai-vertical-catalog';
import { AuditedPricingFacts } from '@/components/audited-catalog';
import { groupUsageRates, parseCatalogNoteLines, PricingSummaryList } from '@/components/pricing-facts-layout';

test('groupUsageRates groups dense Kling and Wan Video tariffs by variant/region', () => {
  const kling = AI_VERTICAL_CATALOG.find((item) => item.slug === 'kling')!;
  assert.ok(kling?.usageRates?.length);

  const klingGroups = groupUsageRates(kling.usageRates!, 'zh');
  assert.ok(klingGroups, 'Kling usageRates should be grouped');
  assert.deepEqual(
    klingGroups.map((g) => g.title),
    ['Kling 4.5 Preview', 'Kling 4.0', 'Kling 4.0 Flash', 'Kling 3.0', 'Kling 3.0 Turbo'],
  );
  assert.equal(
    klingGroups.reduce((sum, g) => sum + g.items.length, 0),
    kling.usageRates!.length,
  );

  const wan = AI_VERTICAL_CATALOG.find((item) => item.slug === 'wan-video')!;
  const wanGroupsZh = groupUsageRates(wan.usageRates!, 'zh');
  assert.ok(wanGroupsZh, 'Wan Video 36 rates should be grouped by region (zh)');
  assert.equal(wanGroupsZh.length, 6);
  assert.equal(wanGroupsZh[0].title, '华北2（北京）');

  const wanGroupsEn = groupUsageRates(wan.usageRates!, 'en');
  assert.ok(wanGroupsEn, 'Wan Video 36 rates should be grouped by region (en)');
  assert.equal(wanGroupsEn.length, 6);

  const tts = AI_VERTICAL_CATALOG.find((item) => item.slug === 'gemini-3.8-flash-tts')!;
  const ttsGroupsEn = groupUsageRates(tts.usageRates!, 'en');
  assert.ok(ttsGroupsEn);
  assert.deepEqual(ttsGroupsEn.map((g) => g.title), ['Text input', 'Audio output']);

  for (const item of AI_VERTICAL_CATALOG) {
    if (!item.usageRates?.length) continue;
    for (const locale of ['zh', 'en']) {
      const groups = groupUsageRates(item.usageRates, locale);
      if (groups) {
        const singles = groups.filter((g) => g.items.length === 1).length;
        assert.ok(singles * 2 <= groups.length, `${locale}/${item.slug} has too many singleton groups`);
      }
    }
  }
});

test('groupUsageRates keeps small rate lists ungrouped', () => {
  const pixverse = AI_VERTICAL_CATALOG.find((item) => item.slug === 'pixverse-v7')!;
  assert.equal(groupUsageRates(pixverse.usageRates!, 'zh'), null);
});

test('parseCatalogNoteLines splits Kling multiline descriptionZh into intro paragraph and bullet items', () => {
  const kling = AI_VERTICAL_CATALOG.find((item) => item.slug === 'kling')!;
  const parsed = parseCatalogNoteLines(kling.descriptionZh!);
  assert.equal(parsed[0].kind, 'paragraph');
  const bullets = parsed.filter((line) => line.kind === 'bullet');
  assert.equal(bullets.length, 4);
  assert.match(bullets[0].heading ?? '', /^Kling 4\.5 Preview/);
  assert.match(bullets[1].heading ?? '', /^Kling 4\.0/);
  assert.match(bullets[2].heading ?? '', /^Kling 4\.0 Flash/);
  assert.match(bullets[3].heading ?? '', /^Kling 3\.0/);
});

test('AuditedPricingFacts renders Kling grouped headers and bullet list instead of flat wall of text', () => {
  const kling = AI_VERTICAL_CATALOG.find((item) => item.slug === 'kling')!;
  const html = renderToStaticMarkup(createElement(AuditedPricingFacts, { item: kling, locale: 'zh' }));
  assert.match(html, /Kling 4\.5 Preview/);
  assert.match(html, /Kling 4\.0 Flash/);
  assert.match(html, /\$0\.049 \/ 秒/);
  assert.match(html, /<ul[^>]*>/);
  assert.match(html, /计费说明与细则/);
});

test('AuditedPricingFacts scales down headline font size for long pricing summaries', () => {
  const jev = AI_VERTICAL_CATALOG.find((item) => item.slug === 'jev-1.16.0')!;
  const html = renderToStaticMarkup(createElement(AuditedPricingFacts, { item: jev, locale: 'zh' }));
  assert.match(html, /text-base font-medium/);
  assert.doesNotMatch(html, /text-2xl font-bold/);
});

test('PricingSummaryList splits semicolon-separated pricing into list items', () => {
  const html = renderToStaticMarkup(
    createElement(PricingSummaryList, {
      pricing: 'Kling 4.5 Preview $0.049–$0.197/s; Kling 4.0 $0.157–$0.549/s',
    }),
  );
  assert.match(html, /<ul[^>]*>/);
  assert.equal((html.match(/<li/g) ?? []).length, 2);
});
