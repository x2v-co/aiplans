import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BailianDeepSeekFlashNote } from '../components/bailian-deepseek-flash-note';
import { BAILIAN_DEEPSEEK_FLASH_VERIFIED } from './bailian-deepseek-flash-note';

for (const locale of ['en', 'zh']) {
  test(`${locale} 1214 list prices preserve region, currency, token units and peak/off-peak rates`, () => {
    const html = renderToStaticMarkup(createElement(BailianDeepSeekFlashNote, { locale }));
    assert.match(html, /data-provider-notice="bailian-deepseek-flash-1214"/);
    assert.match(html, /deepseek-v4\.1-flash-1214/);
    const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(match =>
      [...match[1].matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map(cell => cell[1]));
    assert.deepEqual(rows, locale === 'zh' ? [
      ['地域 / 部署范围', '忙时输入', '忙时输出', '闲时输入', '闲时输出'],
      ['华北2（北京）', '2', '8', '1', '4'],
      ['新加坡 / 国际部署', '2.188', '8.75', '1.094', '4.375'],
    ] : [
      ['Region / deployment scope', 'Peak input', 'Peak output', 'Off-peak input', 'Off-peak output'],
      ['China North 2 (Beijing)', '2', '8', '1', '4'],
      ['Singapore / International deployment', '2.188', '8.75', '1.094', '4.375'],
    ]);
    if (locale === 'zh') {
      assert.match(html, /按量计费刊例.*人民币元\/每百万 Token/);
      assert.match(html, /输入单价不含缓存命中价格，输出包含思维链与回答/);
      assert.match(html, /忙时：UTC\+8 周一至周五 09:00–12:00、14:00–18:00/);
      assert.match(html, /闲时：其余时段，周末（含调休补班的周末）及中国法定节假日全天为闲时/);
      assert.match(html, /以响应结束时刻所属时段确定适用单价/);
      assert.match(html, /同地域、同部署范围的 1017 版本相同/);
    } else {
      assert.match(html, /Pay-as-you-go list prices in CNY per million tokens/);
      assert.match(html, /Input rates exclude cache-hit pricing; output includes reasoning and answers/);
      assert.match(html, /Peak: UTC\+8 Mon–Fri 09:00–12:00 and 14:00–18:00/);
      assert.match(html, /off-peak: all other times, with weekends \(including statutory make-up work weekends\) and Chinese statutory holidays off-peak all day/);
      assert.match(html, /response completion time determines the applicable rate/);
      assert.match(html, /1017 version in the same region and deployment scope/);
    }
    assert.match(html, /UTC\+8/);
    assert.match(html, /dateTime="2026-12-18"/i);
    assert.equal(BAILIAN_DEEPSEEK_FLASH_VERIFIED, '2026-12-18');
    assert.doesNotMatch(html, /08:00 至 22:00|08:00–22:00|22:00 至次日 08:00|22:00–08:00/);
    assert.ok(html.includes('href="https://help.aliyun.com/zh/model-studio/model-pricing"'));
    assert.doesNotMatch(html, /USD|US\$|href="[^\"]*\/models\//);
  });
}

test('qwen provider mounts static 1214 list prices alongside API models without a seed', () => {
  const page = readFileSync(new URL('../app/[locale]/providers/[slug]/catalog-page.tsx', import.meta.url), 'utf8');
  assert.match(page, /\{providerSlug === 'qwen' && <BailianDeepSeekFlashNote locale=\{locale\} \/>\}\s*<ProviderApiModels/);
  assert.equal((page.match(/<BailianDeepSeekFlashNote\b/g) ?? []).length, 1);
  const component = readFileSync(new URL('../components/bailian-deepseek-flash-note.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(component, /new Date|Date\.now|return null|lib\/db/);
});
