import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChatGptDotsNote } from '../components/chatgpt-dots-note';
import {
  CHATGPT_DOTS_ANNOUNCEMENT,
  CHATGPT_DOTS_HELP,
  CHATGPT_DOTS_ENTERPRISE_HELP,
  CHATGPT_WALLET_HELP,
  chatGptDotsNote,
} from './chatgpt-dots-notes';

const personalPlans = ['chatgpt-plus', 'chatgpt-pro-100', 'chatgpt-pro-200', 'chatgpt-pro-500'];

for (const locale of ['en', 'zh']) {
  const zh = locale === 'zh';
  for (const slug of personalPlans) {
    test(`${slug} includes dots, qualified global availability, both rollout sources, and US Wallet (${locale})`, () => {
      const note = chatGptDotsNote(slug, locale)!;
      const plan = slug === 'chatgpt-plus' ? 'Plus' : 'Pro';
      assert.ok(note);
      assert.ok(note.text.includes(zh ? `ChatGPT ${plan} 已包含 dot` : `ChatGPT ${plan} includes your dot`));
      assert.match(note.text, zh
        ? /公告称 dots 现已在 Plus、Pro、Business Standard 和 Business Premium 套餐全球开放/
        : /announcement says dots are now available globally on Plus, Pro, Business Standard, and Business Premium/);
      assert.match(note.text, zh ? /18 岁及以上/ : /18\+/);
      assert.match(note.text, zh ? /受支持地区/ : /supported regions/);
      assert.match(note.text, /EEA/);
      assert.match(note.text, zh ? /英国和瑞士/ : /UK, and Switzerland/);
      assert.match(note.text, zh
        ? /Wallet 帮助仍称 dots 正在 ChatGPT Plus 上逐步推出/
        : /Wallet help still says dots are rolling out gradually on ChatGPT Plus/);
      assert.match(note.text, zh
        ? /Wallet 仅面向在美国、符合条件且拥有 dot 的 ChatGPT Plus 和 Pro 用户/
        : /Wallet is available only to eligible ChatGPT Plus and Pro users in the United States who have a dot/);
      assert.match(note.text, zh ? /每笔购买均须用户审核并批准/ : /Every purchase requires user review and approval/);
      assert.match(note.text, zh ? /生物识别验证/ : /biometric verification/);
      assert.match(note.text, /Face ID/);
      assert.match(note.text, /Touch ID/);
      assert.doesNotMatch(note.text, /2027-01-1[34]/);
      assert.deepEqual(note.sources.map(source => source.url), [CHATGPT_DOTS_ANNOUNCEMENT, CHATGPT_DOTS_HELP, CHATGPT_WALLET_HELP]);
    });
  }

  test(`Enterprise default access, no-fee period, enabled-dot billing, and Work/Codex rates (${locale})`, () => {
    const note = chatGptDotsNote('chatgpt-enterprise', locale)!;
    assert.match(note.text, zh ? /默认启用 dots/ : /enabled by default/);
    assert.match(note.text, zh ? /2027-01-13 不收取额外费用/ : /no additional charge for the dot itself through 2027-01-13/);
    assert.match(note.text, zh ? /自 2027-01-14 起，对所有已启用的 dots 开始计费/ : /billing for all enabled dots begins 2027-01-14/);
    assert.match(note.text, /ChatGPT Work/);
    assert.match(note.text, /Codex/);
    assert.match(note.text, zh ? /现有使用额度/ : /existing usage allowances/);
    assert.match(note.text, zh ? /现有费率/ : /existing rates/);
    assert.match(note.text, zh ? /包括 dot 免收费期间/ : /including during the no-fee period/);
    assert.doesNotMatch(note.text, /Wallet|retirement|退役/);
    assert.deepEqual(note.sources.map(source => source.url), [CHATGPT_DOTS_ANNOUNCEMENT, CHATGPT_DOTS_HELP, CHATGPT_DOTS_ENTERPRISE_HELP]);
  });

  test(`notes render with attributable source links and hide unsupported plans (${locale})`, () => {
    for (const slug of [...personalPlans, 'chatgpt-enterprise']) {
      const html = renderToStaticMarkup(createElement(ChatGptDotsNote, { slug, locale }));
      assert.match(html, /data-plan-notice="chatgpt-dots"/);
      for (const source of chatGptDotsNote(slug, locale)!.sources) {
        assert.ok(html.includes(`href="${source.url}"`));
        assert.ok(html.includes(source.label));
      }
      assert.equal(html.includes(CHATGPT_WALLET_HELP), personalPlans.includes(slug));
    }
    for (const slug of [undefined, null, '', 'chatgpt-pro', 'chatgpt-team', 'chatgpt-free', 'chatgpt-go', 'chatgpt-business', 'chatgpt-business-premium', 'copilot-pro']) {
      assert.equal(chatGptDotsNote(slug, locale), null);
      assert.equal(renderToStaticMarkup(createElement(ChatGptDotsNote, { slug, locale })), '');
    }
  });
}

test('dots notes render alongside voice notes on provider and compare plan cards', () => {
  for (const file of ['src/app/[locale]/providers/[slug]/catalog-page.tsx', 'src/app/[locale]/compare/plans/[model]/compare-plans-view.tsx']) {
    const content = readFileSync(file, 'utf8');
    assert.match(content, /import \{ ChatGptDotsNote \} from '@\/components\/chatgpt-dots-note'/);
    assert.match(content, /<ChatGptVoiceNote slug=\{plan(\.plan\?)?\.slug\} locale=\{locale\} \/>\s*<ChatGptDotsNote slug=\{plan(\.plan\?)?\.slug\} locale=\{locale\} \/>/);
  }
});
