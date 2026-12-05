import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { OpenAIPrivateInferenceNote } from '../components/openai-private-inference-note';
import { hasOpenAIStandardTokenQuote, OPENAI_PRIVATE_INFERENCE_NOTE, OPENAI_PRIVATE_INFERENCE_SOURCES } from './openai-private-inference';

test('Private Inference discloses token uplift, account-team access and Alpha in both locales', () => {
  for (const locale of ['en', 'zh'] as const) {
    const text = OPENAI_PRIVATE_INFERENCE_NOTE.body[locale];
    const html = renderToStaticMarkup(createElement(OpenAIPrivateInferenceNote, { locale }));
    assert.match(text, /Private Inference/);
    assert.match(text, /40%/);
    assert.match(text, /account team/);
    assert.match(text, /Private Inference \(Alpha\)/);
    assert.match(text, locale === 'en' ? /model’s standard token rates/ : /该模型标准 token 费率/);
    assert.match(text, locale === 'en' ? /not self-serve/ : /不支持自助开通/);
    assert.match(text, locale === 'en' ? /not the default or standard price for all users/ : /不是所有用户的默认或标准价格/);
    assert.match(text, locale === 'en' ? /do not specify model coverage, stacking.*non-token fees/ : /未列明适用模型清单、.*叠加方式或非 token 费用/);
    assert.ok(html.includes(text));
    for (const source of OPENAI_PRIVATE_INFERENCE_SOURCES) assert.ok(html.includes(`href="${source.url}"`));
    assert.match(html, /data-api-notice="openai-private-inference"/);
    assert.doesNotMatch(html, /<table|<tr|<td|1\.4|10%|FedRAMP|business\/private-inference\/|\$\d/i);
  }
  assert.deepEqual(OPENAI_PRIVATE_INFERENCE_SOURCES.map(source => source.url), [
    'https://developers.openai.com/api/docs/pricing',
    'https://openai.com/business/private-intelligence/',
  ]);
});

test('model display requires a recorded OpenAI token quote and preserves standard rates', () => {
  // Representative existing frontier quote; this is not a PI applicability list.
  const gpt62SolQuote = Object.freeze({
    providers: Object.freeze({ slug: 'openai', type: 'official' }),
    input_price_per_1m: 12, output_price_per_1m: 60, price_unit: 'per_1m_tokens',
  });
  const before = JSON.stringify(gpt62SolQuote);
  assert.equal(hasOpenAIStandardTokenQuote(gpt62SolQuote), true);
  assert.equal(JSON.stringify(gpt62SolQuote), before);
  assert.equal(hasOpenAIStandardTokenQuote({ ...gpt62SolQuote, price_unit: null }), true);
  assert.equal(hasOpenAIStandardTokenQuote({ ...gpt62SolQuote, providers: { slug: 'openai', type: 'producer' } }), true);
  for (const channel of [
    null, undefined, {},
    { ...gpt62SolQuote, providers: { slug: 'openrouter', type: 'aggregator' } },
    { ...gpt62SolQuote, providers: { slug: 'azure-openai', type: 'official' } },
    { ...gpt62SolQuote, providers: { slug: 'openai', type: 'aggregator' } },
    { ...gpt62SolQuote, is_available: false },
    { ...gpt62SolQuote, price_unit: 'per_image' },
    { ...gpt62SolQuote, input_price_per_1m: null, output_price_per_1m: null },
    { ...gpt62SolQuote, input_price_per_1m: NaN, output_price_per_1m: -1 },
  ]) assert.equal(hasOpenAIStandardTokenQuote(channel), false);
});

test('shared note is hooked into provider API section and existing model official-price card', () => {
  const provider = readFileSync('src/app/[locale]/providers/[slug]/catalog-page.tsx', 'utf8');
  const model = readFileSync('src/app/[locale]/models/[slug]/page.tsx', 'utf8');
  const apiSection = provider.match(/<section aria-labelledby="provider-api-heading"[\s\S]*?<\/section>/)![0];
  assert.match(apiSection, /providerSlug === 'openai' && <OpenAIPrivateInferenceNote locale=\{locale\} \/>/);
  assert.match(apiSection, /<ProviderApiModels/);
  const officialCard = model.match(/\{\/\* Official Price \*\/\}[\s\S]*?<\/Card>/)![0];
  assert.match(officialCard, /hasOpenAIStandardTokenQuote\(officialChannel\) && <OpenAIPrivateInferenceNote locale=\{locale\} \/>/);
  for (const page of [provider, model]) assert.equal((page.match(/<OpenAIPrivateInferenceNote/g) ?? []).length, 1);
});
