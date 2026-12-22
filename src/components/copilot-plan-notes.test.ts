import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { jsx } from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import en from '../../messages/en.json';
import zh from '../../messages/zh.json';
import { CopilotPlanNotes } from './copilot-plan-notes';

test('Copilot source notes render in both locales and missing/older rows render nothing', () => {
  for (const locale of ['en', 'zh'] as const) {
    const messages = locale === 'en' ? en : zh;
    const render = (props: Parameters<typeof CopilotPlanNotes>[0]) => renderToStaticMarkup(jsx(NextIntlClientProvider, {
      locale, timeZone: 'UTC', messages, children: createElement(CopilotPlanNotes, props),
    }));
    for (const props of [{}, { slug: null, notes: null }, { slug: 'copilot-pro' }, { slug: 'copilot-pro', notes: ' ' }, { slug: 'other', notes: 'Other plan' }]) {
      assert.equal(render(props), '');
    }
    const html = render({ slug: 'copilot-pro', notes: 'Training <opt-out> & preview\n[needs-verification] multiplier' });
    assert.ok(html.includes(messages.copilotPlan.notes));
    assert.ok(html.includes('Training &lt;opt-out&gt; &amp; preview'));
    assert.ok(html.includes('[needs-verification] multiplier'));
    for (const model of ['Claude Opus 4.8', 'Claude Opus 5', 'GPT-5.6 Terra', 'Kimi K3', 'Kimi K3.1 Pro', 'MAI-Code-1.1-Flash', 'MAI Code 2 Flash']) assert.ok(html.includes(model));
    assert.ok(html.includes('2026-11-16'));
    assert.ok(html.includes('2026-12-18'));
    assert.ok(html.includes('2026-12-18-github-copilot-models-deprecated-on-december-18-2026'));
    assert.ok(html.includes(messages.copilotPlan.deprecations));
    assert.ok(html.includes(messages.copilotPlan.annualIndividualKeeps));
  }
});
