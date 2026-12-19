import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QwenOmniRealtimeNote } from '../components/qwen-omni-realtime-note';
import {
  QWEN_OMNI_REALTIME_RATES,
  QWEN_OMNI_REALTIME_SOURCE,
  QWEN_OMNI_REALTIME_VERIFIED,
  qwenOmniRealtimeCopy,
} from './qwen-omni-realtime-note';

for (const locale of ['en', 'zh']) {
  test(`${locale} Qwen3.5-Omni-Realtime note renders voice output billing rule, rates, source and verification date`, () => {
    const c = qwenOmniRealtimeCopy(locale);
    assert.equal(c.rows.length, 4);
    const html = renderToStaticMarkup(createElement(QwenOmniRealtimeNote, { locale }));
    assert.match(html, /data-provider-notice="qwen-omni-realtime"/);

    const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(match =>
      [...match[1].matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map(cell => cell[1]));
    assert.deepEqual(rows, locale === 'zh' ? [
      ['地域 / 部署范围', '模型', '文本/图像输入', '音频输入', '文本输出', '音频输出'],
      ['华北2（北京）', 'qwen3.5-omni-plus-realtime', '¥10', '¥80', '¥60', '¥300'],
      ['华北2（北京）', 'qwen3.5-omni-flash-realtime', '¥3.3', '¥27', '¥20', '¥107'],
      ['新加坡 / 国际部署', 'qwen3.5-omni-plus-realtime', '¥15.74', '¥123.65', '¥92.93', '¥464.64'],
      ['新加坡 / 国际部署', 'qwen3.5-omni-flash-realtime', '¥4.12', '¥33.72', '¥24.73', '¥132.65'],
    ] : [
      ['Region / deployment scope', 'Model', 'Input text/image', 'Input audio', 'Output text', 'Output audio'],
      ['China North 2 (Beijing)', 'qwen3.5-omni-plus-realtime', '¥10', '¥80', '¥60', '¥300'],
      ['China North 2 (Beijing)', 'qwen3.5-omni-flash-realtime', '¥3.3', '¥27', '¥20', '¥107'],
      ['Singapore / International deployment', 'qwen3.5-omni-plus-realtime', '¥15.74', '¥123.65', '¥92.93', '¥464.64'],
      ['Singapore / International deployment', 'qwen3.5-omni-flash-realtime', '¥4.12', '¥33.72', '¥24.73', '¥132.65'],
    ]);

    if (locale === 'zh') {
      assert.match(html, /输出语音时，Qwen3\.8-Omni-Flash-Realtime 和 Qwen3\.5-Omni-Realtime 系列模型的音频及对应文本分别按音频输出和文本输出单价计费/);
      assert.match(html, /按量计费刊例.*人民币元\/每百万 Token/);
      assert.match(html, /核验日期/);
    } else {
      assert.match(html, /When outputting voice, for Qwen3\.8-Omni-Flash-Realtime and Qwen3\.5-Omni-Realtime series models, audio output and corresponding text output are billed separately at audio output and text output unit prices/);
      assert.match(html, /Pay-as-you-go list prices in CNY per million tokens/);
      assert.match(html, /Last verified/);
    }

    assert.match(html, /<time dateTime="2026-12-18">2026-12-18<\/time>/i);
    assert.ok(html.includes(`href="${QWEN_OMNI_REALTIME_SOURCE}"`));
    assert.doesNotMatch(html, /USD|US\$|href="[^"]*\/models\//);
  });
}

test('qwen provider mounts static Qwen3.5-Omni-Realtime note in API section without a seed', () => {
  assert.equal(QWEN_OMNI_REALTIME_VERIFIED, '2026-12-18');
  assert.equal(QWEN_OMNI_REALTIME_SOURCE, 'https://help.aliyun.com/zh/model-studio/model-pricing');
  assert.equal(QWEN_OMNI_REALTIME_RATES.length, 4);

  const page = readFileSync(new URL('../app/[locale]/providers/[slug]/catalog-page.tsx', import.meta.url), 'utf8');
  assert.match(page, /import \{ QwenOmniRealtimeNote \} from '@\/components\/qwen-omni-realtime-note';/);
  const apiSection = page.match(/<section aria-labelledby="provider-api-heading"[\s\S]*?<\/section>/)?.[0];
  assert.ok(apiSection);
  assert.match(apiSection, /\{providerSlug === 'qwen' && <QwenOmniRealtimeNote locale=\{locale\} \/>\}/);
  assert.ok(apiSection.indexOf('<QwenOmniRealtimeNote') < apiSection.indexOf('<ProviderApiModels'));
  assert.equal((page.match(/<QwenOmniRealtimeNote\b/g) ?? []).length, 1);

  for (const path of ['../components/qwen-omni-realtime-note.tsx', './qwen-omni-realtime-note.ts']) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /new Date|Date\.now|return null|lib\/db/);
  }
});
