import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QwenTokenPlanNote } from '../components/qwen-token-plan-note';
import {
  QWEN_TOKEN_PLAN_CN_SOURCE, QWEN_TOKEN_PLAN_INTL_SOURCE,
  QWEN_TOKEN_PLAN_NEW_USER_UNTIL, QWEN_TOKEN_PLAN_NIGHT_VERIFIED, QWEN_TOKEN_PLAN_VERIFIED, qwenTokenPlanCopy,
} from './qwen-token-plan-note';

for (const locale of ['en', 'zh']) {
  test(`${locale} note renders four exact tiers, both currencies, deadline and official evidence`, () => {
    const c = qwenTokenPlanCopy(locale);
    assert.equal(c.heading, locale === 'zh' ? '百炼 Token Plan 个人版' : 'Model Studio Token Plan (Personal)');
    assert.equal(c.tiers.length, 4);
    const expected = [
      ['Lite', '20,000', '¥39', 'US$6', '¥19.5', 'US$3', '1-2'],
      ['Essential', '45,000', '¥79', 'US$10', '¥39.5', 'US$5', '2-3'],
      ['Standard', '80,000', '¥139', 'US$18', '3-4'],
      ['Pro', '200,000', '¥312', 'US$43', '6-8'],
    ];
    for (const [index, terms] of expected.entries()) {
      const tier = c.tiers[index];
      assert.equal(tier.name, terms[0]);
      for (const term of terms.slice(1)) assert.ok(tier.text.includes(term), `${tier.name}: ${term}`);
      if (index >= 2) assert.match(tier.text, /无新客半价|no new-user half price/);
    }
    assert.match(c.body, /2027-01-01 00:00:00/);
    assert.match(c.body, /UTC\+8/);
    assert.match(c.body, /CNY/);
    assert.match(c.body, /USD/);
    if (locale === 'zh') {
      assert.match(c.body, /新客限时价有效期至 2027-01-01 00:00:00（UTC\+8）/);
      assert.match(c.body, /北京地域.*新加坡地域/);
      assert.match(c.body, /新客半价仅适用于 Lite、Essential.*同一用户下所有账号均从未购买/);
      assert.match(c.body, /官方标准月价/);
      assert.match(c.body, /交互使用，不支持批量任务或后端服务/);
    } else {
      assert.ok(c.body.includes(QWEN_TOKEN_PLAN_NEW_USER_UNTIL));
      assert.match(c.body, /Beijing region only.*Singapore region only/);
      assert.match(c.body, /half price applies to Lite and Essential only.*all accounts under the same user have never bought/);
      assert.match(c.body, /Official standard monthly list prices/);
      assert.match(c.body, /Interactive use in coding\/agent tools only, not batch tasks or backend services/);
    }
    const html = renderToStaticMarkup(createElement(QwenTokenPlanNote, { locale }));
    assert.match(html, /data-provider-notice="qwen-token-plan"/);
    assert.ok(html.includes(c.heading));
    assert.ok(html.includes(c.body));
    for (const source of [QWEN_TOKEN_PLAN_CN_SOURCE, QWEN_TOKEN_PLAN_INTL_SOURCE]) assert.ok(html.includes(`href="${source}"`));
    assert.match(html, /dateTime="2026-12-08"/i);
    for (const tier of c.tiers) assert.ok(html.includes(tier.text));
  });
}

for (const locale of ['en', 'zh']) {
  test(`${locale} night discount is visible with China-site evidence and its own verification date`, () => {
    const html = renderToStaticMarkup(createElement(QwenTokenPlanNote, { locale }));
    const night = html.match(/<div[^>]*data-token-plan-offer="night-discount"[^>]*>([\s\S]*?)<\/div>/)?.[1];
    assert.ok(night);
    assert.match(night, /deepseek-v4\.1-flash-1214/);
    assert.match(night, /22:00.*08:00/);
    if (locale === 'zh') {
      assert.match(night, /中国站 Token Plan 个人版限时夜间折扣/);
      assert.match(night, /每晚 22:00 至次日 08:00.*享 5 折/);
      assert.match(night, /活动内容和有效期以官方最新说明为准/);
    } else {
      assert.match(night, /Limited-time night discount.*China site/);
      assert.match(night, /50% discount every night.*the next day/);
      assert.match(night, /Offer terms and validity.*latest official documentation/);
    }
    assert.ok(night.includes(`href="${QWEN_TOKEN_PLAN_CN_SOURCE}"`));
    assert.ok(!night.includes(QWEN_TOKEN_PLAN_INTL_SOURCE));
    assert.match(night, /dateTime="2026-12-15"/i);
    assert.equal(QWEN_TOKEN_PLAN_NIGHT_VERIFIED, '2026-12-15');
    assert.match(html, /dateTime="2026-12-08"/i);
  });
}

test('notice always renders and qwen provider mounts it independently of plans and dates', () => {
  const component = readFileSync(new URL('../components/qwen-token-plan-note.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(component, /new Date|Date\.now|return null|isActive/);
  const page = readFileSync(new URL('../app/[locale]/providers/[slug]/catalog-page.tsx', import.meta.url), 'utf8');
  assert.match(page, /\{providerSlug === 'qwen' && <QwenTokenPlanNote locale=\{locale\} \/>\}/);
  assert.equal((page.match(/<QwenTokenPlanNote\b/g) ?? []).length, 1);
  assert.equal(QWEN_TOKEN_PLAN_VERIFIED, '2026-12-08');
  assert.equal(QWEN_TOKEN_PLAN_CN_SOURCE, 'https://help.aliyun.com/zh/model-studio/token-plan-personal-overview');
  assert.equal(QWEN_TOKEN_PLAN_INTL_SOURCE, 'https://www.alibabacloud.com/help/en/model-studio/token-plan-personal-overview');
});
