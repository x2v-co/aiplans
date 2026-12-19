import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractListPriceRows,
  extractTokenHubHyEntries,
  extractTokenHubTableRows,
  isTencentModelName,
  parseListPriceRows,
  parseTokenHubRows,
} from './hunyuan-dynamic';

const cell = (t: string) => `<td><div><span data-slate-string="true">${t}</span></div></td>`;
const row = (cells: string[]) => `<tr>${cells.map(cell).join('')}</tr>`;

const legacyHtml = `<table><tr>${cell('产品名')}${cell('免费额度')}</tr><tr>${cell('Hunyuan-a13b')}${cell('共100万 tokens')}</tr></table>
<table><tr>${cell('产品名')}${cell('刊例价（每&nbsp;百万 tokens）')}</tr>
<tr>${cell('Hunyuan-a13b')}<td><div>输入：0.5元</div><div>输出：2元 </div></td></tr>
<tr>${cell('Tencent HY Vision 1.5 Instruct')}<td><div>输入：3元</div><div>输出：9元</div></td></tr>
<tr>${cell('Hunyuan-embedding')}<td><div>输入：0.7元</div><div>输出：0.7元</div></td></tr>
<tr>${cell('腾讯元器')}<td><div>输入：100元</div><div>输出：100元</div></td></tr></table>`;

const tokenHubHeader = [
  '模型名称',
  'model（调用参数）',
  '条件 （token）',
  '峰谷计费',
  '推理输入 （元/百万 tokens）',
  '推理输出 （元/百万 tokens）',
  '缓存命中 （元/百万 tokens）',
  '缓存写入-5min（元/百万 tokens）',
  '缓存写入-1h（元/百万 tokens）',
];

const tokenHubHtml = `
<table>
  ${row(tokenHubHeader)}
  ${row(['Hy4 flash', 'hy4-flash', '-', '-', '0.5', '2', '0.02', '-', '-'])}
  ${row(['Hy4', 'hy4', '-', '-', '6', '18', '0.3', '-', '-'])}
  ${row(['Hy4 preview', 'hy4-preview', '-', '-', '6', '18', '0.3', '-', '-'])}
  ${row(['Hy3', 'hy3', '-', '-', '1', '4', '0.25', '-', '-'])}
  ${row(['Hy-MT3-Pro', 'hy-mt3-pro hy-mt2-pro', '-', '-', '0.5', '2', '-', '-', '-'])}
  ${row(['Hy-MT3-Plus', 'hy-mt3-plus hy-mt2-plus', '-', '-', '0.5', '2', '-', '-', '-'])}
  ${row(['Hy-MT3-Lite', 'hy-mt3-lite hy-mt2-lite', '-', '-', '0.3', '1.2', '-', '-', '-'])}
  ${row(['Hy-Role-Latest', 'hunyuan-role-latest', '-', '-', '2.4', '9.6', '-', '-', '-'])}
  ${row(['Hy-Role', 'hy-role', '-', '-', '2.4', '9.6', '-', '-', '-'])}
  ${row(['DeepSeek V4.1 Flash 经济版', 'deepseek-v4.1-flash-economy', '-', '空闲时段', '0.8', '3.2', '0.016', '', ''])}
  ${row(['', '', '', '高峰时段', '1.6', '6.4', '0.032', '', ''])}
  ${row(['GLM-5.3', 'glm-5.3', '-', '-', '8', '28', '2', '-', '-'])}
</table>
<!-- Second table is 新加坡 region with different prices and must be ignored -->
<table>
  ${row(tokenHubHeader)}
  ${row(['Hy4', 'hy4', '-', '-', '9', '27', '0.45', '-', '-'])}
  ${row(['Hy-Role-Latest', 'hunyuan-role-latest', '-', '-', '9.9', '29.9', '-', '-', '-'])}
  ${row(['Hy-Role', 'hy-role', '-', '-', '9.9', '29.9', '-', '-', '-'])}
</table>`;

test('parses the TokenHub Guangzhou table, ignores Singapore and other vendors, and emits only unambiguous legacy mappings', () => {
  const rows = extractTokenHubTableRows(tokenHubHtml);
  assert.equal(rows.length, 13);

  const hyEntries = extractTokenHubHyEntries(rows);
  assert.equal(hyEntries.has('hy4'), true);
  assert.equal(hyEntries.has('hy-role'), true);
  assert.equal(hyEntries.has('hunyuan-role-latest'), true);
  assert.equal(hyEntries.has('deepseek-v4.1-flash-economy'), false);
  assert.equal(hyEntries.has('glm-5.3'), false);

  // Only legacy hunyuan-role is emitted (from Guangzhou 2.4/9.6, not Singapore 9.9/29.9).
  // New hy4/hy3/hy-mt3 rows are NOT emitted as new products.
  const prices = parseTokenHubRows(rows);
  assert.deepEqual(
    prices.map(p => [p.modelName, p.modelSlug, p.inputPricePer1M, p.outputPricePer1M, p.currency]),
    [['hunyuan-role', 'hunyuan-role', 2.4, 9.6, 'CNY']],
  );
});

test('refuses ambiguous hunyuan-role mapping when hy-role and hunyuan-role-latest disagree', () => {
  const disagreeing = [
    tokenHubHeader,
    ['Hy-Role-Latest', 'hunyuan-role-latest', '-', '-', '2.4', '9.6', '-', '-', '-'],
    ['Hy-Role', 'hy-role', '-', '-', '3.0', '12.0', '-', '-', '-'],
  ];
  assert.deepEqual(parseTokenHubRows(disagreeing), []);
});

test('parses the legacy SSR 刊例价 table fallback and skips non-chat rows', () => {
  const prices = parseListPriceRows(extractListPriceRows(legacyHtml));
  assert.deepEqual(prices.map(p => [p.modelName, p.inputPricePer1M, p.outputPricePer1M]), [
    ['hunyuan-a13b', 0.5, 2],
    ['hy-vision-1.5-instruct', 3, 9],
  ]);
});

test('returns no rows when neither pricing table is present', () => {
  assert.deepEqual(extractTokenHubTableRows('<html><body>shell</body></html>'), []);
  assert.deepEqual(extractListPriceRows('<html><body>shell</body></html>'), []);
});

test('hy-* canonical names are attributed to Tencent (hy-vision-1.5 was skipped as unknown provider)', () => {
  assert.equal(isTencentModelName('hy-vision-1.5-instruct'), true);
  assert.equal(isTencentModelName('hunyuan-a13b'), true);
  assert.equal(isTencentModelName('Tencent HY 2.0 Think'), true);
  assert.equal(isTencentModelName('why-not-model'), false);
  assert.equal(isTencentModelName('gpt-6'), false);
});
