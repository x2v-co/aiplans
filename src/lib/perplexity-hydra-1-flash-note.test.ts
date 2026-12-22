import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PerplexityHydra1FlashNote } from '../components/perplexity-hydra-1-flash-note';

for (const locale of ['en', 'zh']) {
  test(`${locale} Perplexity Hydra 1 Flash shows official USD rates, limits, sources and verification date`, () => {
    const html = renderToStaticMarkup(createElement(PerplexityHydra1FlashNote, { locale }));
    assert.match(html, /data-provider-notice="perplexity-hydra-1-flash"/);
    const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(match =>
      [...match[1].matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map(cell => cell[1]));
    assert.deepEqual(rows, [
      locale === 'zh' ? ['模型', '输入', '输出', '缓存读取'] : ['Model', 'Input', 'Output', 'Cache read'],
      ['perplexity/hydra-1-flash', '$0.15', '$0.50', '$0.03'],
    ]);
    if (locale === 'zh') {
      assert.match(html, /Perplexity 官方 perplexity\/hydra-1-flash 刊例/);
      assert.match(html, /美元（USD）\/每百万 Token/);
      assert.match(html, /不包含 Orchestrator API 上的第三方模型价格/);
      assert.match(html, /自 2026-12-16 起在 Perplexity Agent API 与 Orchestrator API 上架/);
      assert.match(html, /上下文窗口 1,048,576 tokens；最大输出 32,768 tokens/);
      assert.match(html, /核验日期/);
    } else {
      assert.match(html, /Perplexity official perplexity\/hydra-1-flash list prices/);
      assert.match(html, /USD per million tokens/);
      assert.match(html, /third-party Orchestrator API models are not included/);
      assert.match(html, /Available on the Perplexity Agent API and Orchestrator API since 2026-12-16/);
      assert.match(html, /Context window 1,048,576 tokens; maximum output 32,768 tokens/);
      assert.match(html, /Last verified/);
    }
    assert.match(html, /<time dateTime="2026-12-17">2026-12-17<\/time>/i);
    assert.ok(html.includes('href="https://docs.perplexity.ai/docs/agent-api/models"'));
    assert.ok(html.includes('href="https://docs.perplexity.ai/docs/orchestrator/models"'));
    assert.doesNotMatch(html, /CNY|人民币|href="[^"]*\/models\//);
  });
}

test('only perplexity mounts the static Hydra 1 Flash note in the provider API section without a seed', () => {
  const page = readFileSync(new URL('../app/[locale]/providers/[slug]/catalog-page.tsx', import.meta.url), 'utf8');
  assert.match(page, /import \{ PerplexityHydra1FlashNote \} from '@\/components\/perplexity-hydra-1-flash-note';/);
  const apiSection = page.match(/<section aria-labelledby="provider-api-heading"[\s\S]*?<\/section>/)?.[0];
  assert.ok(apiSection);
  assert.match(apiSection, /\{providerSlug === 'perplexity' && <PerplexityHydra1FlashNote locale=\{locale\} \/>\}/);
  assert.ok(apiSection.indexOf('<PerplexityHydra1FlashNote') < apiSection.indexOf('<ProviderApiModels'));
  assert.equal((page.match(/<PerplexityHydra1FlashNote\b/g) ?? []).length, 1);
  for (const path of ['../components/perplexity-hydra-1-flash-note.tsx', './perplexity-hydra-1-flash-note.ts']) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /new Date|Date\.now|return null|lib\/db|api_channel_prices|deferredDbSeed|manual.?seed/i);
  }
});
