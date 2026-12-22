import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { OpenAIChatWorkMergeNote } from '../components/openai-chat-work-merge-note';
import {
  OPENAI_CHAT_WORK_MERGE_NOTE,
  OPENAI_CHAT_WORK_MERGE_SOURCES,
  OPENAI_CHAT_WORK_MERGE_VERIFIED,
} from './openai-chat-work-merge-note';

const EXPECTED_SOURCE_URL = 'https://help.openai.com/en/articles/20001733-bringing-chat-and-work-together-in-chatgpt';

for (const locale of ['en', 'zh'] as const) {
  test(`${locale} renders Chat / Work merge, Instant unlimited text, shared usage pool, date and source`, () => {
    const html = renderToStaticMarkup(createElement(OpenAIChatWorkMergeNote, { locale }));
    assert.match(html, /^<aside\b[^>]*data-plan-notice="openai-chat-work-merge"/);
    assert.ok(html.includes(OPENAI_CHAT_WORK_MERGE_NOTE.heading[locale]));
    assert.ok(html.includes(OPENAI_CHAT_WORK_MERGE_NOTE.body[locale]));
    for (const point of OPENAI_CHAT_WORK_MERGE_NOTE.points[locale]) {
      assert.ok(html.includes(point));
    }

    if (locale === 'zh') {
      assert.match(html, /Chat \/ Work/);
      assert.match(html, /Pro、Business 已可用.*Enterprise 为 beta.*Plus/);
      assert.match(html, /Codex 桌面端仍独立/);
      assert.match(html, /Instant 上的文本对话无限量.*防滥用规则.*不计入用量配额.*联网搜索.*上传文件提问.*Python/);
      assert.match(html, /更高推理档\/高阶模型、Voice、生图及 Codex 活动计入共享配额池/);
      assert.match(html, /Business Standard\/Premium/);
      assert.match(html, /核验日期/);
    } else {
      assert.match(html, /separate Chat and Work tabs/);
      assert.match(html, /Pro and Business.*beta for Enterprise.*rolling out to Plus/);
      assert.match(html, /Codex desktop app remains separate/);
      assert.match(html, /Instant.*unlimited.*abuse guardrails.*do not count toward usage limits.*web search.*questions on uploaded files.*Python/);
      assert.match(html, /Higher reasoning tiers\/advanced models, Voice, image generation, and Codex activity count toward a shared usage pool/);
      assert.match(html, /Business Standard\/Premium/);
      assert.match(html, /Last verified/);
    }

    assert.equal(OPENAI_CHAT_WORK_MERGE_VERIFIED, '2026-12-18');
    assert.match(html, /<time dateTime="2026-12-18">2026-12-18<\/time>/i);
    assert.ok(html.includes(`href="${EXPECTED_SOURCE_URL}"`));
    assert.deepEqual(OPENAI_CHAT_WORK_MERGE_SOURCES.map(source => source.url), [EXPECTED_SOURCE_URL]);

    // Official wording uses "Instant" alone; do not invent full model names.
    assert.doesNotMatch(html, /\bGPT-[\w.-]+\s+Instant\b/i);
  });
}

test('non-zh locale falls back to English copy', () => {
  const html = renderToStaticMarkup(createElement(OpenAIChatWorkMergeNote, { locale: 'ja' }));
  assert.ok(html.includes(OPENAI_CHAT_WORK_MERGE_NOTE.heading.en));
});

test('only openai mounts the static note below #provider-plans-heading and above the plan list without DB/seed/Date.now', () => {
  const page = readFileSync(new URL('../app/[locale]/providers/[slug]/catalog-page.tsx', import.meta.url), 'utf8');
  assert.match(page, /import \{ OpenAIChatWorkMergeNote \} from '@\/components\/openai-chat-work-merge-note';/);

  const mount = "{providerSlug === 'openai' && <OpenAIChatWorkMergeNote locale={locale} />}";
  assert.ok(page.includes(mount));
  assert.equal((page.match(/<OpenAIChatWorkMergeNote\b/g) ?? []).length, 1);

  const plansHeadingIdx = page.indexOf('id="provider-plans-heading"');
  const mountIdx = page.indexOf(mount);
  const plansListIdx = page.indexOf('{plans.length > 0 ? (');
  assert.ok(plansHeadingIdx > -1 && mountIdx > plansHeadingIdx && mountIdx < plansListIdx);

  const apiSection = page.match(/<section aria-labelledby="provider-api-heading"[\s\S]*?<\/section>/)?.[0];
  assert.ok(apiSection);
  assert.doesNotMatch(apiSection, /OpenAIChatWorkMergeNote/);

  for (const path of ['./openai-chat-work-merge-note.ts', '../components/openai-chat-work-merge-note.tsx']) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /new Date|Date\.now|return null|lib\/db|fetch\(|seed|openai-plan-review|plans\.features/i);
  }
});
