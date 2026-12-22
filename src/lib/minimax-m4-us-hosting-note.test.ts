import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MiniMaxM4UsHostingNote } from '../components/minimax-m4-us-hosting-note';
import { MINIMAX_M4_US_HOSTING_ENDPOINT } from './minimax-m4-us-hosting-note';

for (const locale of ['en', 'zh']) {
  test(`${locale} MiniMax M4 US Hosting shows partner USD rates, endpoint, ZDR, sources and verification date`, () => {
    const html = renderToStaticMarkup(createElement(MiniMaxM4UsHostingNote, { locale }));
    assert.match(html, /data-provider-notice="minimax-m4-us-hosting"/);
    const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(match =>
      [...match[1].matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map(cell => cell[1]));
    assert.deepEqual(rows, [
      locale === 'zh' ? ['模型', '输入', '输出', '缓存读取'] : ['Model', 'Input', 'Output', 'Cache read'],
      ['MiniMax-M4 US Hosting (by partners)', '$1.20', '$4.65', '$0.075'],
      ['MiniMax-M4-Highspeed US Hosting (by partners)', '$2.40', '$9.30', '$0.15'],
    ]);
    if (locale === 'zh') {
      assert.match(html, /MiniMax US Hosting（by partners）刊例/);
      assert.match(html, /美元（USD）\/每百万 Token/);
      assert.match(html, /pay-as-you-go/);
      assert.match(html, new RegExp(MINIMAX_M4_US_HOSTING_ENDPOINT));
      assert.match(html, /Zero Data Retention \(ZDR\)/);
      assert.match(html, /核验日期/);
    } else {
      assert.match(html, /MiniMax US Hosting \(by partners\) list prices/);
      assert.match(html, /USD per million tokens/);
      assert.match(html, /Pay-as-you-go only/);
      assert.match(html, new RegExp(MINIMAX_M4_US_HOSTING_ENDPOINT));
      assert.match(html, /Zero Data Retention \(ZDR\)/);
      assert.match(html, /Last verified/);
    }
    assert.match(html, /<time dateTime="2026-12-17">2026-12-17<\/time>/i);
    assert.ok(html.includes('href="https://platform.minimax.io/docs/pricing/overview.md"'));
    assert.ok(html.includes('href="https://platform.minimax.io/docs/guides/models-intro.md"'));
    assert.doesNotMatch(html, /CNY|人民币|deferredDbSeed|manual.?seed/i);
  });
}

test('only minimax-global mounts the static MiniMax M4 US Hosting note without a seed', () => {
  const page = readFileSync(new URL('../app/[locale]/providers/[slug]/catalog-page.tsx', import.meta.url), 'utf8');
  assert.match(page, /import \{ MiniMaxM4UsHostingNote \} from '@\/components\/minimax-m4-us-hosting-note';/);
  const apiSection = page.match(/<section aria-labelledby="provider-api-heading"[\s\S]*?<\/section>/)?.[0];
  assert.ok(apiSection);
  assert.match(apiSection, /\{providerSlug === 'minimax-global' && <MiniMaxM4UsHostingNote locale=\{locale\} \/>\}/);
  assert.ok(apiSection.indexOf('<MiniMaxM4UsHostingNote') < apiSection.indexOf('<ProviderApiModels'));
  assert.equal((page.match(/<MiniMaxM4UsHostingNote\b/g) ?? []).length, 1);
  for (const path of ['../components/minimax-m4-us-hosting-note.tsx', './minimax-m4-us-hosting-note.ts']) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /new Date|Date\.now|return null|lib\/db|api_channel_prices|deferredDbSeed|manual.?seed/i);
  }
});
