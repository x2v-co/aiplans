import assert from 'node:assert/strict';
import test from 'node:test';
import { billingRedirectNote } from './billing-redirect';

test('Xing preview explains the Bailian discount and original rates without an expiry or cache discount', () => {
  for (const locale of ['zh', 'en']) {
    const note = billingRedirectNote('xing-xing4-1-preview', locale)!;
    assert.match(note, /Xing\/Xing4\.1-Preview/);
    assert.match(note, locale === 'zh' ? /华北2（北京）/ : /North China 2 \(Beijing\)/);
    assert.match(note, locale === 'zh' ? /限时 1 折/ : /limited-time 90% discount \(pay 10% of the original price\)/);
    assert.match(note, locale === 'zh' ? /原价为每百万 tokens 输入 1\.5 元 \/ 输出 6 元/ : /Original prices per million tokens: input CNY 1\.5 \/ output CNY 6/);
    assert.match(note, locale === 'zh' ? /本页渠道价格保留原价/ : /channel prices on this page retain these original rates/);
    assert.match(note, locale === 'zh' ? /官方未公布折扣截止日期/ : /No discount end date has been announced/);
    assert.match(note, locale === 'zh' ? /限时折扣仅供参考/ : /limited-time discount is for reference only/);
    assert.match(note, locale === 'zh' ? /以百炼控制台和账单为准/ : /subject to the Bailian console and bill/);
    assert.ok(note.includes('https://help.aliyun.com/zh/model-studio/model-pricing'));
    assert.deepEqual(note.match(/\d{4}-\d{2}-\d{2}/g), ['2026-12-15']);
    assert.doesNotMatch(note, /缓存|cach|0\.03|0\.15|0\.6|promo_ends_at|LimitedTimeOfferMark/i);
    for (const slug of ['xing', 'xing4-1-preview', 'xing-xing4-1-preview-other', 'gpt-5']) {
      assert.equal(billingRedirectNote(slug, locale), null);
    }
  }
});

test('grok-code-fast-1 explains both official billing targets and leaves the old price', () => {
  for (const locale of ['en', 'zh']) {
    const note = billingRedirectNote('grok-code-fast-1', locale)!;
    assert.match(note, /grok-build-0\.1/);
    assert.match(note, /grok-4\.3/);
    assert.match(note, /\$1\.25/);
    assert.match(note, /\$2\.50/);
    assert.match(locale === 'zh' ? note : note, /200k/);
  }
  assert.match(billingRedirectNote('grok-code-fast-1', 'zh')!, /待核验/);
  assert.equal(billingRedirectNote('gpt-5', 'en'), null);
});

test('MiMo v2.5 slugs explain auto-routing, billing model and removal time', () => {
  for (const [slug, from, to, price] of [
    ['xiaomi-mimo-v2-5-pro', 'mimo-v2.5-pro', 'mimo-v2.6-pro', /¥3 \/ ¥6/],
    ['xiaomi-mimo-v2-5', 'mimo-v2.5', 'mimo-v2.6-flash', /¥1 \/ ¥2/],
  ] as const) {
    for (const locale of ['en', 'zh']) {
      const note = billingRedirectNote(slug, locale)!;
      assert.ok(note.includes(from) && note.includes(to));
      assert.match(note, /2026-10-21 10:00/);
      assert.match(note, /2026-10-14/);
      assert.match(note, price);
      assert.match(note, /mimo\.mi\.com\/docs\/en-US\/updates\/deprecate/);
    }
  }
  assert.equal(billingRedirectNote('xiaomi-mimo-v2-6-pro', 'en'), null);
});

test('Kimi K2 models carry the undated Moonshot deprecation notice; K3 does not', () => {
  for (const slug of ['kimi-k2.6', 'kimi-k2.7-code-highspeed', 'moonshotai-kimi-k2-thinking']) {
    for (const locale of ['en', 'zh']) {
      const note = billingRedirectNote(slug, locale)!;
      assert.match(note, /2026-10-31/);
      assert.match(note, locale === 'zh' ? /12 月底/ : /end of December 2026/);
      assert.match(note, /platform\.moonshot\.cn\/docs\/pricing\/chat/);
      assert.doesNotMatch(note, /2026-12-\d\d/);
    }
  }
  assert.equal(billingRedirectNote('kimi-k3', 'en'), null);
  assert.equal(billingRedirectNote('moonshotai-kimi-k3-1-pro', 'zh'), null);
});

test('Gemini 2.5 Pro / Flash explain the 2026-12-01 auto-route, target rates and breaking changes', () => {
  for (const [slug, from, to, price] of [
    ['gemini-2.5-pro', 'gemini-2.5-pro', 'gemini-3.8-flash', /\$0\.75/],
    ['google-gemini-gemini-2-5-pro-batch', 'gemini-2.5-pro', 'gemini-3.8-flash', /Batch/],
    ['gemini-2.5-flash', 'gemini-2.5-flash', 'gemini-3.5-flash-lite', /\$0\.30/],
    ['google-gemini-gemini-2-5-flash-batch', 'gemini-2.5-flash', 'gemini-3.5-flash-lite', /Batch/],
  ] as const) {
    for (const locale of ['en', 'zh']) {
      const note = billingRedirectNote(slug, locale)!;
      assert.ok(note.includes(from) && note.includes(to), `${slug} ${locale}`);
      assert.match(note, /2026-11-02/);
      assert.match(note, /2026-12-01/);
      assert.match(note, /thinking_level/);
      assert.match(note, price);
      assert.match(note, /ai\.google\.dev\/gemini-api\/docs\/changelog/);
    }
  }
  assert.match(billingRedirectNote('gemini-2.5-pro', 'en')!, /\$1\.50 \/ \$7\.50 \/ \$0\.15 from 2027-01-01/);
  for (const slug of ['gemini-2.5-flash-lite', 'gemini-2.5-flash-image', 'gemini-3.8-flash']) assert.equal(billingRedirectNote(slug, 'en'), null);
  const flash35 = billingRedirectNote('gemini-3.5-flash', 'en')!;
  assert.match(flash35, /gemini-3\.6-flash/);
  assert.match(flash35, /N\/A/);
  assert.match(flash35, /\$0\.75/);
  const flash37 = billingRedirectNote('gemini-3.7-flash', 'zh')!;
  assert.match(flash37, /gemini-3\.8-flash/);
  assert.match(flash37, /不关停/);
  const flash = billingRedirectNote('deepseek-v4-flash', 'en')!;
  assert.match(flash, /deepseek-v4-flash-vision-exp|V4 Flash Vision Exp/);
  assert.match(flash, /deepseek-flash/);
  assert.match(billingRedirectNote('deepseek-v4-flash-vision-exp', 'zh')!, /V4\.1 Flash/);
});

test('Gemini 4 Argon explains deprecation, Carbon billing and migration options in both locales', () => {
  for (const locale of ['en', 'zh']) {
    const note = billingRedirectNote('gemini-4-argon', locale)!;
    assert.match(note, /2026-12-15/);
    assert.match(note, locale === 'zh' ? /已弃用 gemini-4-argon/ : /deprecated gemini-4-argon/);
    assert.match(note, locale === 'zh' ? /Google AI Studio 不可选/ : /no longer be selected in Google AI Studio/);
    assert.match(note, locale === 'zh'
      ? /API 请求会自动路由到 gemini-4-carbon，并按 Gemini 4 Carbon 的价格计费/
      : /API requests to gemini-4-argon automatically route to gemini-4-carbon and are billed at Gemini 4 Carbon rates/);
    assert.match(note, locale === 'zh' ? /把模型名改为 gemini-4-carbon/ : /updating the model string to gemini-4-carbon/);
    assert.match(note, locale === 'zh' ? /gemini-4-neon 获得更快响应/ : /gemini-4-neon for faster responses/);
    assert.ok(note.includes('https://ai.google.dev/gemini-api/docs/deprecations'));
    assert.doesNotMatch(note, /\$|¥/);
    for (const slug of ['gemini-4-carbon', 'gemini-4-neon', 'gemini-4-hydrogen']) {
      assert.equal(billingRedirectNote(slug, locale), null);
    }
  }
});
