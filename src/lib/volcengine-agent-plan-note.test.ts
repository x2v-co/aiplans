import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { VolcengineAgentPlanNote } from '../components/volcengine-agent-plan-note';
import { volcengineAgentPlanCopy } from './volcengine-agent-plan-note';

for (const locale of ['zh', 'en']) {
  const zh = locale === 'zh';
  test(`${locale} renders all four CNY monthly tiers, AFP quotas and exact 1214 eligibility`, () => {
    const c = volcengineAgentPlanCopy(locale);
    const html = renderToStaticMarkup(createElement(VolcengineAgentPlanNote, { locale }));
    assert.ok(html.includes(zh ? '火山方舟 Agent Plan 个人版' : 'Volcengine Ark Agent Plan (Personal)'));
    assert.match(html, /CNY/);
    const rows = [...html.matchAll(/<li>(.*?)<\/li>/g)].map(match => match[1]);
    assert.equal(rows.length, 4);
    for (const [index, [name, price, quota]] of [
      ['Small', '40', '20,000'],
      ['Medium', '200', '100,000'],
      ['Large', '500', '250,000'],
      ['Max', '1000', '500,000'],
    ].entries()) {
      const row = rows[index];
      assert.ok(row.includes(`<strong>${name}</strong>`));
      assert.ok(row.includes(zh ? `¥${price}/月` : `¥${price}/month`));
      assert.ok(row.includes(zh ? `${quota} AFP/月` : `${quota} AFP/month`));
      assert.ok(row.includes(zh
        ? `${index === 0 ? '不支持' : '支持'} deepseek-v4.1-flash-1214。`
        : `deepseek-v4.1-flash-1214 ${index === 0 ? 'not supported' : 'supported'}.`));
    }
    assert.ok(html.includes(c.body));
  });

  test(`${locale} renders the dated coefficient offer and long-term terms with official sources`, () => {
    const html = renderToStaticMarkup(createElement(VolcengineAgentPlanNote, { locale }));
    assert.match(html, /data-provider-notice="volcengine-agent-plan"/);
    assert.match(html, /Agent\/Coding Plan/);
    assert.match(html, zh ? /仅限.*Medium、Large 和 Max.*Small 不支持/ : /Only for.*Medium, Large and Max.*Small is not supported/);
    assert.match(html, /2026-12-15.*2027-01-31 23:59:59/);
    assert.match(html, zh ? /抵扣系数为 0\.75.*2\.5 的 3 折/ : /deduction coefficient is 0\.75.*30% of the original 2\.5 \(70% off\)/);
    assert.match(html, zh ? /结束后.*长期模型抵扣系数为 1\.25.*2\.5 的 5 折/ : /After.*ends.*long-term model deduction coefficient is 1\.25.*50% of the original 2\.5/);
    assert.match(html, zh ? /套餐月价与月额度不变/ : /monthly plan prices and allowances stay the same/);
    for (const doc of ['agent-plan-personal-plan-overview', 'agent-plan-personal-model-discount']) {
      assert.ok(html.includes(`href="https://ark.volcengine.com/region:cn-beijing/docs/${doc}.md"`));
    }
    assert.match(html, /dateTime="2026-12-15"/i);
  });
}

test('volcengine mounts the static notice once outside the database plan list', () => {
  const page = readFileSync(new URL('../app/[locale]/providers/[slug]/catalog-page.tsx', import.meta.url), 'utf8');
  const mount = "{providerSlug === 'volcengine' && <VolcengineAgentPlanNote locale={locale} />}";
  assert.ok(page.includes(mount));
  assert.equal((page.match(/<VolcengineAgentPlanNote\b/g) ?? []).length, 1);
  assert.ok(page.indexOf(mount) < page.indexOf('{plans.length > 0 ? ('));
  for (const path of ['./volcengine-agent-plan-note.ts', '../components/volcengine-agent-plan-note.tsx']) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /new Date|Date\.now|return null|from ['"][^'"]*(?:\/db|queries)|fetch\(/);
  }
});
