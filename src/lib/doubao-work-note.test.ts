import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DoubaoWorkNote } from '../components/doubao-work-note';
import {
  DOUBAO_WORK_NOTE,
  DOUBAO_WORK_SOURCES,
  DOUBAO_WORK_VERIFIED,
} from './doubao-work-note';

const EXPECTED_SOURCE_URLS = [
  'https://www.thepaper.cn/newsDetail_forward_34762213',
  'https://www.doubao.com/',
  'https://www.doubao.com/work/pricing',
];

for (const locale of ['zh', 'en'] as const) {
  const zh = locale === 'zh';

  test(`${locale} renders the model, subscription quota and limited-time multiplier without an end date`, () => {
    const html = renderToStaticMarkup(createElement(DoubaoWorkNote, { locale }));
    assert.match(html, /^<aside\b[^>]*data-plan-notice="doubao-work"/);
    for (const field of Object.values(DOUBAO_WORK_NOTE)) {
      const copy = field[locale];
      for (const text of typeof copy === 'string' ? [copy] : copy) {
        assert.ok(html.includes(text), `Missing copy: ${text}`);
      }
    }
    assert.match(html, /豆包工作/);
    assert.match(html, /Kimi K3\.2 Flash/);
    assert.match(html, /2026-12-22/);
    assert.match(html, /0\.08x/);
    assert.match(html, /新上线 0\.08x/);
    assert.match(html, zh ? /额度统一从用户的豆包订阅中扣减/ : /deducted from the user’s Doubao subscription quota/);
    assert.match(html, zh ? /限时优惠期间额度消耗倍率为 0\.08x，结束日期未公布/ : /limited-time quota consumption multiplier of 0\.08x.*end date has not been announced/);
    assert.match(html, zh ? /首个 Flash 模型.*1M tokens 上下文.*原生图片、视频输入/ : /first Flash model.*1M-token context window.*native image and video input/);

    assert.equal(DOUBAO_WORK_VERIFIED, '2026-12-23');
    assert.match(html, /<time dateTime="2026-12-23">2026-12-23<\/time>/i);
    assert.match(html, zh ? /核验日期/ : /Last verified/);
    assert.deepEqual(DOUBAO_WORK_SOURCES.map(source => source.url), EXPECTED_SOURCE_URLS);
    for (const url of EXPECTED_SOURCE_URLS) {
      assert.ok(html.includes(`href="${url}"`));
    }
    assert.match(html, /2026-12-22 21:05/);
  });

  test(`${locale} renders official seat prices, points and bonus terms without personal prices`, () => {
    const html = renderToStaticMarkup(createElement(DoubaoWorkNote, { locale }));
    const rows = [...html.matchAll(/<li>(.*?)<\/li>/g)].map(match => match[1]);
    assert.equal(rows.length, 3);
    assert.match(html, zh ? /仅列出团队 \/ 企业席位套餐.*个人版价格官方定价页未列出/ : /team \/ enterprise seat plans only.*Personal-plan pricing is not listed on the official Doubao Work pricing page/);
    assert.match(rows[0], /标准套餐/);
    assert.match(rows[0], zh ? /1～500 人团队/ : /teams of 1–500/);
    assert.match(rows[0], zh ? /月付 ¥99 \/ 席 \/ 月.*年付 ¥990 \/ 席 \/ 年.*¥82\.5 \/ 席 \/ 月/ : /¥99 \/ seat \/ month with monthly billing.*¥990 \/ seat \/ year with annual billing.*¥82\.5 \/ seat \/ month/);
    assert.match(rows[0], zh ? /基础点数 1,000 点\/席\/月，限时加赠 500 点\/席\/月/ : /Base points: 1,000 \/ seat \/ month; limited-time bonus: 500 \/ seat \/ month/);
    assert.match(rows[1], /领航套餐/);
    assert.match(rows[1], zh ? /面向 AI 用量较大的企业/ : /enterprises with higher AI usage/);
    assert.match(rows[1], zh ? /月付 ¥198 \/ 席 \/ 月.*年付 ¥1,988 \/ 席 \/ 年.*¥166 \/ 席 \/ 月/ : /¥198 \/ seat \/ month with monthly billing.*¥1,988 \/ seat \/ year with annual billing.*¥166 \/ seat \/ month/);
    assert.match(rows[1], zh ? /基础点数 2,000 点\/席\/月，限时加赠 2,000 点\/席\/月/ : /Base points: 2,000 \/ seat \/ month; limited-time bonus: 2,000 \/ seat \/ month/);
    assert.match(rows[2], /高阶定制方案/);
    assert.match(rows[2], zh ? /定制化报价 \/ 联系销售，未列出价格/ : /custom quote \/ contact sales; no listed price/);
    assert.doesNotMatch(rows[2], /¥|\d/);
    assert.match(html, zh ? /12 月 31 日前新购、增购或续费/ : /new purchases, add-ons or renewals before December 31/);
    assert.match(html, zh ? /订阅期间按月发放，组织内共享，未使用点数每月重置/ : /issued monthly during the subscription and shared within the organization; unused points reset monthly/);
    assert.doesNotMatch(html, /(?:68|200|500)\s*元|¥\s*(?:68|200|500)\b/);
  });
}

test('non-zh locale falls back to English copy', () => {
  const html = renderToStaticMarkup(createElement(DoubaoWorkNote, { locale: 'ja' }));
  assert.ok(html.includes(DOUBAO_WORK_NOTE.heading.en));
});

test('only volcengine and seed mount the note beside Agent Plan and outside the catalog plan list', () => {
  const page = readFileSync(new URL('../app/[locale]/providers/[slug]/catalog-page.tsx', import.meta.url), 'utf8');
  assert.match(page, /import \{ DoubaoWorkNote \} from '@\/components\/doubao-work-note';/);
  const mount = "{(providerSlug === 'volcengine' || providerSlug === 'seed') && <DoubaoWorkNote locale={locale} />}";
  assert.ok(page.includes(mount));
  assert.equal((page.match(/<DoubaoWorkNote\b/g) ?? []).length, 1);
  const allowedProviders = [...mount.matchAll(/providerSlug === '([^']+)'/g)].map(match => match[1]);
  assert.deepEqual(allowedProviders, ['volcengine', 'seed']);
  for (const slug of ['openai', 'anthropic', 'qwen', 'kimi']) {
    assert.ok(!allowedProviders.includes(slug));
  }
  const agentPlanMount = "{providerSlug === 'volcengine' && <VolcengineAgentPlanNote locale={locale} />}";
  assert.ok(page.includes(`${agentPlanMount}\n        ${mount}`));
  assert.ok(page.indexOf(mount) < page.indexOf('{plans.length > 0 ? ('));
  const apiSection = page.match(/<section aria-labelledby="provider-api-heading"[\s\S]*?<\/section>/)?.[0];
  assert.ok(apiSection);
  assert.doesNotMatch(apiSection, /DoubaoWorkNote/);
});

test('plans index mounts the note after the intro and before catalog filters', () => {
  const page = readFileSync(new URL('../app/[locale]/plans/catalog-page.tsx', import.meta.url), 'utf8');
  assert.match(page, /import \{ DoubaoWorkNote \} from '@\/components\/doubao-work-note';/);
  const mount = '<DoubaoWorkNote locale={locale} />';
  assert.equal((page.match(/<DoubaoWorkNote\b/g) ?? []).length, 1);
  assert.ok(page.indexOf(mount) > page.indexOf('{copy.description}'));
  assert.ok(page.indexOf(mount) < page.indexOf('<LimitedTimeOfferToggle'));
});

test('note copy and component are static without database access or runtime expiry', () => {
  for (const path of ['./doubao-work-note.ts', '../components/doubao-work-note.tsx']) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /new Date|Date\.now|return null|from ['"][^'"]*(?:\/db|queries)|fetch\(|drizzle|migration|seed/i);
  }
});
