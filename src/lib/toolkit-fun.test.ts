import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  buildToolkitFunUrl,
  estimateMarkdownTokenSavings,
  getToolkitFunCopy,
  monthlyInputCostUsdFromEstimate,
  toolkitFunDataset,
  type ToolkitFunVariant,
} from './toolkit-fun';
import { ToolkitFunCallout } from '../components/toolkit-fun-callout';

test('buildToolkitFunUrl attaches required UTM params per variant and optional encoded model param', () => {
  const variants: ToolkitFunVariant[] = ['tool-pricing', 'calculator', 'guide', 'compare', 'model'];
  for (const variant of variants) {
    const url = new URL(buildToolkitFunUrl(variant));
    assert.equal(url.origin + url.pathname, 'https://toolkit.fun/document-to-markdown');
    assert.equal(url.searchParams.get('utm_source'), 'aiplans');
    assert.equal(url.searchParams.get('utm_medium'), 'referral');
    assert.equal(url.searchParams.get('utm_campaign'), `aiplans-${variant}`);
    assert.equal(url.searchParams.get('model'), null);
  }

  const withModel = buildToolkitFunUrl('model', 'claude-opus-4-6');
  assert.equal(
    withModel,
    'https://toolkit.fun/document-to-markdown?utm_source=aiplans&utm_medium=referral&utm_campaign=aiplans-model&model=claude-opus-4-6',
  );

  const encodedModel = buildToolkitFunUrl('model', 'qwen/qwen3:thinking');
  assert.match(encodedModel, /&model=qwen%2Fqwen3%3Athinking$/);
  assert.equal(new URL(encodedModel).searchParams.get('model'), 'qwen/qwen3:thinking');

  // Whitespace-only modelSlug does not append empty model param
  assert.equal(new URL(buildToolkitFunUrl('model', '   ')).searchParams.get('model'), null);
});

test('estimateMarkdownTokenSavings computes 35%-60% savings and suppresses negligible inputs', () => {
  assert.equal(estimateMarkdownTokenSavings(null), null);
  assert.equal(estimateMarkdownTokenSavings(undefined), null);
  assert.equal(estimateMarkdownTokenSavings(0), null);
  assert.equal(estimateMarkdownTokenSavings(0.5), null);
  assert.equal(estimateMarkdownTokenSavings(Number.NaN), null);

  const savings = estimateMarkdownTokenSavings(100);
  assert.ok(savings);
  assert.equal(savings.lowUsd, 35);
  assert.equal(savings.highUsd, 60);
  assert.equal(savings.midUsd, 48);
});

test('monthlyInputCostUsdFromEstimate converts native input cost and applies batch discount', () => {
  const usdCost = monthlyInputCostUsdFromEstimate(
    {
      monthlyRequests: 1000,
      monthlyInputTokens: 10_000_000,
      monthlyOutputTokens: 2_000_000,
      uncachedInputCost: 20,
      cachedInputCost: 0,
      outputCost: 10,
      batchSavings: 0,
      monthlyCost: 30,
      monthlyCostUsd: 30,
    },
    'USD',
    50,
    0.5,
  );
  // 50% batch * 50% discount => 25% off $20 => $15
  assert.equal(usdCost, 15);
});

test('ToolkitFunCallout renders clean sister-product markup without sponsored rel', () => {
  const htmlZh = renderToStaticMarkup(
    createElement(ToolkitFunCallout, {
      variant: 'calculator',
      locale: 'zh',
      monthlyInputCostUsd: 100,
      modelSlug: 'claude-opus-vs-gpt-5',
    }),
  );
  assert.match(htmlZh, /toolkit\.fun\/document-to-markdown/);
  assert.match(htmlZh, /utm_campaign=aiplans-calculator/);
  assert.match(htmlZh, /rel="noopener noreferrer"/);
  assert.doesNotMatch(htmlZh, /sponsored/);
  assert.match(htmlZh, /data-channel-slug="toolkit-fun"/);
  assert.match(htmlZh, /data-model-slug="claude-opus-vs-gpt-5"/);
  assert.match(htmlZh, /35%–60%/);
  assert.match(htmlZh, /\$48/);

  const htmlEn = renderToStaticMarkup(
    createElement(ToolkitFunCallout, {
      variant: 'compare',
      locale: 'en',
      modelSlug: 'deepseek-v3-vs-gpt-4o',
    }),
  );
  assert.match(htmlEn, /utm_campaign=aiplans-compare/);
  assert.match(htmlEn, /data-model-slug="deepseek-v3-vs-gpt-4o"/);
  assert.doesNotMatch(htmlEn, /[?&]model=/);
  assert.match(htmlEn, /Document to Markdown/);

  const htmlGuide = renderToStaticMarkup(
    createElement(ToolkitFunCallout, {
      variant: 'guide',
      locale: 'zh',
      modelSlug: 'openai-api-pricing',
    }),
  );
  assert.match(htmlGuide, /utm_campaign=aiplans-guide/);
  assert.match(htmlGuide, /data-model-slug="openai-api-pricing"/);
  assert.doesNotMatch(htmlGuide, /[?&]model=/);
  // Must stay compatible with codex-pro200.test.ts multiplier copy guard on calculator page
  for (const locale of ['zh', 'en']) {
    for (const variant of ['tool-pricing', 'calculator', 'guide', 'compare', 'model'] as const) {
      const copy = getToolkitFunCopy(variant, locale, 120, 'Claude Opus 4.6');
      const joined = `${copy.badge} ${copy.title} ${copy.description} ${copy.cta} ${copy.footnote}`;
      assert.doesNotMatch(joined, /倍率|提升\s*[\dX]|\d+(?:\.\d+)?\s*倍|\d+(?:\.\d+)?\s*(?:x|times|fold)\b/i);
    }
  }

  const htmlModelZh = renderToStaticMarkup(
    createElement(ToolkitFunCallout, {
      variant: 'model',
      locale: 'zh',
      modelSlug: 'claude-opus-4-6',
      modelName: 'Claude Opus 4.6',
    }),
  );
  assert.match(htmlModelZh, /utm_campaign=aiplans-model/);
  assert.match(htmlModelZh, /model=claude-opus-4-6/);
  assert.match(htmlModelZh, /Claude Opus 4\.6/);
  assert.match(htmlModelZh, /rel="noopener noreferrer"/);
  assert.doesNotMatch(htmlModelZh, /sponsored/);

  const htmlModelEn = renderToStaticMarkup(
    createElement(ToolkitFunCallout, {
      variant: 'model',
      locale: 'en',
      modelSlug: 'claude-opus-4-6',
      modelName: 'Claude Opus 4.6',
    }),
  );
  assert.match(htmlModelEn, /utm_campaign=aiplans-model/);
  assert.match(htmlModelEn, /model=claude-opus-4-6/);
  assert.match(htmlModelEn, /Claude Opus 4\.6/);
});

test('toolkitFunDataset populates funnel analytics dataset attributes', () => {
  assert.deepEqual(toolkitFunDataset('guide', 'openai-api-pricing'), {
    'data-channel-slug': 'toolkit-fun',
    'data-model-slug': 'openai-api-pricing',
    'data-toolkit-variant': 'guide',
  });
});
