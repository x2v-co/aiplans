import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QoderMiniMaxM4FreeNote } from '../components/qoder-minimax-m4-free-note';
import {
  isQoderMiniMaxM4FreeNoteActive,
  QODER_MINIMAX_M4_FREE_END,
  QODER_MINIMAX_M4_FREE_SOURCE,
  QODER_MINIMAX_M4_FREE_VERIFIED,
  qoderMiniMaxM4FreeCopy,
} from './qoder-minimax-m4-free';

for (const locale of ['en', 'zh']) {
  test(`${locale} copy preserves the International window, eligibility and Credits rules`, () => {
    const { heading, body } = qoderMiniMaxM4FreeCopy(locale);
    assert.match(heading, /Qoder International.*MiniMax M4/);
    for (const term of ['2026-12-08 01:00', '2026-12-12 24:00', 'UTC+8', 'Lite', 'Pro', 'Pro+', 'Ultra', '0×', '0.16×', '20%']) {
      assert.ok(body.includes(term), `Missing ${term}`);
    }
    if (locale === 'en') {
      assert.match(body, /Newly registered users and existing paid individual users \(Lite, Pro, Pro\+, Ultra\)/);
      assert.match(body, /Free users and Teams and Enterprise users are not eligible for the free quota/);
      assert.match(body, /consume no Credits, even with a zero Credits balance/);
      assert.match(body, /After the daily quota is used up.*0\.16×.*with available Credits/);
      assert.match(body, /automatically; no redemption is required/);
      assert.match(body, /resets daily at 00:00 \(UTC\+8\); unused quota does not roll over/);
      assert.match(body, /daily quota size is not published; quotas may vary by account type or promotion phase.*check the in-product message/);
      assert.match(body, /Qoder International subscription-Credits promotion, not a MiniMax API list price/);
      assert.match(body, /may adjust the terms, quota, or timing.*updating the official promotion page/);
    } else {
      assert.match(body, /新注册用户及既有付费个人用户（Lite、Pro、Pro\+、Ultra）/);
      assert.match(body, /Free 用户、Teams 和 Enterprise 用户不参与免费额度/);
      assert.match(body, /不消耗 Credits，Credits 余额为 0 也可使用/);
      assert.match(body, /当日额度用完后，如有可用 Credits.*0\.16×/);
      assert.match(body, /每日自动获得.*无需兑换/);
      assert.match(body, /每日 00:00（UTC\+8）重置，未用完不结转/);
      assert.match(body, /每日免费额度数量官方未公布，不同账户类型或活动阶段可能不同，以产品内提示为准/);
      assert.match(body, /Qoder International 订阅 Credits 活动，不是 MiniMax API 刊例价/);
      assert.match(body, /可能调整活动条款、额度或时间，并通过更新官方活动页面公布/);
    }
    assert.doesNotMatch(`${heading} ${body}`, /unlimited|无限|\d[\d,.]*\s*(?:次|requests?\b|calls?\b)/i);
  });

  test(`${locale} server note renders the source and verified date, then disappears at expiry`, () => {
    const html = renderToStaticMarkup(createElement(QoderMiniMaxM4FreeNote, {
      locale, now: new Date('2026-12-12T23:59:00+08:00'),
    }));
    assert.match(html, /data-provider-notice="qoder-minimax-m4-free"/);
    assert.ok(html.includes(qoderMiniMaxM4FreeCopy(locale).heading));
    assert.ok(html.includes(qoderMiniMaxM4FreeCopy(locale).body));
    assert.ok(html.includes(`href="${QODER_MINIMAX_M4_FREE_SOURCE}"`));
    assert.match(html, new RegExp(`dateTime="${QODER_MINIMAX_M4_FREE_VERIFIED}"`, 'i'));
    assert.equal(renderToStaticMarkup(createElement(QoderMiniMaxM4FreeNote, {
      locale, now: new Date('2026-12-13T00:00:00+08:00'),
    })), '');
    assert.equal(QoderMiniMaxM4FreeNote({ locale, now: new Date('2026-12-13T01:00:00+08:00') }), null);
  });
}

test('expiry uses the exact UTC instant, without a start gate', () => {
  assert.equal(QODER_MINIMAX_M4_FREE_END, '2026-12-12T16:00:00Z');
  assert.equal(QODER_MINIMAX_M4_FREE_VERIFIED, '2026-12-08');
  assert.equal(QODER_MINIMAX_M4_FREE_SOURCE, 'https://docs.qoder.com/events/minimax-m4-discount');
  assert.equal(isQoderMiniMaxM4FreeNoteActive(new Date('2026-12-07T00:00:00Z')), true);
  assert.equal(isQoderMiniMaxM4FreeNoteActive(new Date('2026-12-12T23:59:00+08:00')), true);
  assert.equal(isQoderMiniMaxM4FreeNoteActive(new Date('2026-12-12T15:59:59.999Z')), true);
  assert.equal(isQoderMiniMaxM4FreeNoteActive(new Date('2026-12-13T00:00:00+08:00')), false);
  assert.equal(isQoderMiniMaxM4FreeNoteActive(new Date('2026-12-12T16:00:00Z')), false);
  assert.equal(isQoderMiniMaxM4FreeNoteActive(new Date('2026-12-13T00:00:00Z')), false);
});

test('provider page renders the note only for Qoder using render-time now', () => {
  const page = readFileSync(new URL('../app/[locale]/providers/[slug]/catalog-page.tsx', import.meta.url), 'utf8');
  assert.match(page, /\{providerSlug === 'qoder' && <QoderMiniMaxM4FreeNote locale=\{locale\} now=\{now\} \/>\}/);
  assert.equal((page.match(/<QoderMiniMaxM4FreeNote\b/g) ?? []).length, 1);
});
