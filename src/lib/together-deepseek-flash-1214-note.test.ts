import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TogetherDeepSeekFlash1214Note } from '../components/together-deepseek-flash-1214-note';

for (const locale of ['en', 'zh']) {
  test(`${locale} Together 1214 and 1214 Fast channel prices show USD token rates, source and verification date without TPS`, () => {
    const html = renderToStaticMarkup(createElement(TogetherDeepSeekFlash1214Note, { locale }));
    assert.match(html, /data-provider-notice="together-deepseek-flash-1214"/);
    const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(match =>
      [...match[1].matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map(cell => cell[1]));
    assert.deepEqual(rows, [
      locale === 'zh' ? ['模型', '输入', '缓存输入', '输出'] : ['Model', 'Input', 'Cached input', 'Output'],
      ['DeepSeek V4.1 Flash 1214', '$0.24', '$0.0048', '$0.96'],
      ['DeepSeek V4.1 Flash 1214 Fast', '$0.48', '$0.0096', '$1.92'],
    ]);
    if (locale === 'zh') {
      assert.match(html, /Together AI 渠道价，不是 DeepSeek 官方价/);
      assert.match(html, /美元（USD）\/每百万 Token/);
      assert.match(html, /保留本页已有的 1017 渠道价/);
      assert.match(html, /核验日期/);
    } else {
      assert.match(html, /Together AI channel rates, not official DeepSeek rates/);
      assert.match(html, /USD per million tokens/);
      assert.match(html, /alongside the existing 1017 channel rates on this page/);
      assert.match(html, /Last verified/);
    }
    assert.match(html, /DeepSeek V4\.1 Flash 1017/);
    assert.match(html, /1017 Fast/);
    assert.match(html, /\$0\.60/);
    assert.match(html, /\$0\.012/);
    assert.match(html, /\$2\.40/);
    assert.match(html, /<time dateTime="2026-12-18">2026-12-18<\/time>/i);
    assert.ok(html.includes('href="https://www.together.ai/pricing"'));
    assert.doesNotMatch(html, /CNY|人民币|href="[^"]*\/models\//);
    assert.doesNotMatch(html, /\btps\b|tokens?\s*\/\s*s|tok\/s|650\+/i);
  });
}

test('only together-ai mounts the static 1214 note in the provider API section without a seed', () => {
  const page = readFileSync(new URL('../app/[locale]/providers/[slug]/catalog-page.tsx', import.meta.url), 'utf8');
  assert.match(page, /import \{ TogetherDeepSeekFlash1214Note \} from '@\/components\/together-deepseek-flash-1214-note';/);
  const apiSection = page.match(/<section aria-labelledby="provider-api-heading"[\s\S]*?<\/section>/)?.[0];
  assert.ok(apiSection);
  assert.match(apiSection, /\{providerSlug === 'together-ai' && <TogetherDeepSeekFlash1214Note locale=\{locale\} \/>\}/);
  assert.ok(apiSection.indexOf('<TogetherDeepSeekFlash1214Note') < apiSection.indexOf('<ProviderApiModels'));
  assert.equal((page.match(/<TogetherDeepSeekFlash1214Note\b/g) ?? []).length, 1);
  for (const path of ['../components/together-deepseek-flash-1214-note.tsx', './together-deepseek-flash-1214-note.ts']) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /new Date|Date\.now|return null|lib\/db|api_channel_prices|deferredDbSeed|manual.?seed/i);
    assert.doesNotMatch(source, /\btps\b|tokens?\s*\/\s*s|tok\/s|650\+/i);
  }
});
