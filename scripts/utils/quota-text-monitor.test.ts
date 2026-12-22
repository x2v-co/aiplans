import assert from 'node:assert/strict';
import test from 'node:test';
import {
  contentHash, extractText, lineDiff, monitorOptions, normalizeQuotaText,
  snapshotDecision, type SnapshotState,
} from './quota-text-monitor';
import { QUOTA_TEXT_SOURCES } from '../config/quota-text-sources';

test('extracts visible quota text with inline phrases and table rows intact', () => {
  const html = `<!doctype html><html><head><style>.limit{}</style></head><body>
    <script>window.usage = 'nonce123';</script><!-- messages 999 -->
    <h2>Usage limits</h2><p>100
      <strong>messages</strong> &amp; 20&#32;requests</p>
    <table><tr><th>Tokens</th><td>500</td></tr></table>
    <svg><text>extra limit</text></svg><p>5&#x2d;hour reset</p>
    <noscript>Enable JS for messages</noscript><template>weekly noise</template>
  </body></html>`;
  assert.equal(normalizeQuotaText(extractText(html)), 'Usage limits\n100 messages & 20 requests\nTokens 500\n5-hour reset');
});

test('normalization removes whitespace, timestamp metadata and nonce noise but preserves quota numbers', () => {
  const before = '  Usage  limit: 50\trequests  nonce=abc123 updated at: 2026-10-10T08:30:00Z\r\nweekly tokens: 200  request-id=old-123';
  const after = 'Usage limit: 50 requests nonce=new456 updated at: 2026-10-15T09:45:00Z\nweekly tokens: 200 request-id=new-567';
  assert.equal(normalizeQuotaText(before), normalizeQuotaText(after));
  assert.equal(contentHash(normalizeQuotaText(before)), contentHash(normalizeQuotaText(after)));
  assert.notEqual(contentHash(normalizeQuotaText(after)), contentHash(normalizeQuotaText(after.replace('50', '60'))));
  const promo = 'Usage limit doubles until 2026-10-31';
  assert.equal(normalizeQuotaText(promo), promo);
  assert.notEqual(contentHash(normalizeQuotaText(promo)), contentHash(normalizeQuotaText(promo.replace('31', '30'))));
});

test('filters all required quota concepts in English and Chinese without matching x inside words', () => {
  const relevant = [
    'Usage resets', 'Message cap', '100 tokens', 'Every 5 hours', '5-hour reset',
    'Weekly pool', '20x more', '20× more', 'x 5 allowance', '2倍', '今日额度', '每月100次',
    '100 prompts', '20 requests', 'Limit changed',
  ];
  assert.equal(normalizeQuotaText([...relevant, 'Experience', 'Contact sales', 'Copyright 2026', 'Updated at: 2026-10-15'].join('\n')), relevant.join('\n'));
  assert.equal(normalizeQuotaText(extractText('<script>usage limit 100</script><div>Welcome</div>')), '');
});

test('line diff is short, shows additions/removals, counts duplicates and catches reorder-only changes', () => {
  assert.equal(lineDiff('100 messages\nweekly reset', '200 messages\nweekly reset'), '- 100 messages\n+ 200 messages');
  assert.equal(lineDiff('Tokens 5\nTokens 5', 'Tokens 5'), '- Tokens 5');
  assert.equal(lineDiff('usage\nweekly', 'weekly\nusage'), '(quota lines reordered)');
  assert.equal(lineDiff('usage', 'usage'), '');
  assert.equal(lineDiff('', 'one\ntwo\nthree', 2), '+ one\n+ two\n…');
  assert.ok(lineDiff('', 'x'.repeat(1000)).length <= 300);
});

function snapshot(text: string, changed = false, alertedAt: string | null = null): SnapshotState {
  return { contentHash: contentHash(text), extractedText: text, changed, alertedAt };
}

test('first snapshot is baseline, unchanged text is quiet, new text alerts once', () => {
  const a = snapshot('Usage 10');
  const b = snapshot('Usage 20', true);
  assert.deepEqual(snapshotDecision(undefined, undefined, a.contentHash), { insert: true, changed: false, alert: false });
  assert.deepEqual(snapshotDecision(a, a, a.contentHash), { insert: false, changed: false, alert: false });
  assert.deepEqual(snapshotDecision(a, undefined, b.contentHash), { insert: true, changed: true, alert: true });
  assert.equal(snapshotDecision(b, { ...b, alertedAt: '2026-10-15' }, b.contentHash).alert, false);
});

test('reversion to baseline or an already-alerted version does not alert or insert again', () => {
  const a = snapshot('Usage 10');
  const b = snapshot('Usage 20', true, '2026-10-15');
  assert.deepEqual(snapshotDecision(b, a, a.contentHash), { insert: false, changed: false, alert: false });
  assert.deepEqual(snapshotDecision(a, b, b.contentHash), { insert: false, changed: true, alert: false });
});

test('failed changed-version alert remains retryable without a duplicate snapshot/evidence insert', () => {
  const b = snapshot('Usage 20', true);
  assert.deepEqual(snapshotDecision(b, b, b.contentHash), { insert: false, changed: true, alert: true });
});

test('CLI is safe by default, supports source filtering and rejects ambiguous flags', () => {
  assert.deepEqual(monitorOptions([]), { dryRun: true, sourceId: undefined, testAlert: false });
  assert.deepEqual(monitorOptions(['--source=claude-usage', '--dry-run']), { dryRun: true, sourceId: 'claude-usage', testAlert: false });
  assert.deepEqual(monitorOptions(['--apply']), { dryRun: false, sourceId: undefined, testAlert: false });
  assert.deepEqual(monitorOptions(['--test-alert']), { dryRun: true, sourceId: undefined, testAlert: true });
  for (const args of [['--test-alert', '--apply'], ['--test-alert', '--dry-run'], ['--test-alert', '--source=a'], ['--apply', '--dry-run'], ['--source='], ['--unknown'], ['--source=a', '--source=b']]) {
    assert.throws(() => monitorOptions(args));
  }
});

test('pricing normalization keeps currency, credit, bare numeric and quota lines while default quota mode stays unchanged', () => {
  const sample = [
    'Hero tagline without price',
    'Usage limits: 50 messages',
    'Standard video $0.12/s',
    'Enterprise US$1,200/month',
    'CN tier ￥1.5 / min',
    'RMB rate 0.8元/次',
    'INR tier ₹9,999',
    'EUR plan €9.99',
    'Starter pack 600 credits',
    '充值 500 积分',
    '20',
    '1,200',
    '0.005',
    'Contact sales',
    'Updated at: 2026-12-19',
  ].join('\n');
  // Default quota behavior must remain unchanged.
  assert.equal(normalizeQuotaText(sample), 'Usage limits: 50 messages\nRMB rate 0.8元/次');
  assert.equal(normalizeQuotaText(sample, 'quota'), normalizeQuotaText(sample));
  // Pricing mode retains quota lines plus prices, credits, and bare numeric cells.
  assert.equal(normalizeQuotaText(sample, 'pricing'), [
    'Usage limits: 50 messages',
    'Standard video $0.12/s',
    'Enterprise US$1,200/month',
    'CN tier ¥1.5 / min',
    'RMB rate 0.8元/次',
    'INR tier ₹9,999',
    'EUR plan €9.99',
    'Starter pack 600 credits',
    '充值 500 积分',
    '20',
    '1,200',
    '0.005',
  ].join('\n'));
  // Zero-width chars and whitespace normalization still apply in pricing mode.
  assert.equal(
    normalizeQuotaText('  Video\u200b  $0.12 / s  nonce=abc  ', 'pricing'),
    normalizeQuotaText('Video $0.12 / s nonce=xyz', 'pricing'),
  );
  assert.notEqual(
    contentHash(normalizeQuotaText('Video $0.12 / s', 'pricing')),
    contentHash(normalizeQuotaText('Video $0.15 / s', 'pricing')),
  );
});

test('official source ids are unique, stable, use HTTPS, and vertical sources are configured as pricing', () => {
  assert.equal(new Set(QUOTA_TEXT_SOURCES.map((source) => source.id)).size, QUOTA_TEXT_SOURCES.length);
  assert.equal(new Set(QUOTA_TEXT_SOURCES.map((source) => source.url)).size, QUOTA_TEXT_SOURCES.length);
  assert.ok(QUOTA_TEXT_SOURCES.length >= 19);
  for (const id of ['opencode-go', 'google-ai-ultra', 'worldlabs-api-pricing', 'decart-pricing', 'fal-cosmos-3', 'odyssey', 'runway-gwm']) {
    assert.ok(QUOTA_TEXT_SOURCES.some((source) => source.id === id));
  }
  const verticalSources = QUOTA_TEXT_SOURCES.filter((source) => source.id.startsWith('vertical-'));
  assert.ok(verticalSources.length > 0);
  for (const source of QUOTA_TEXT_SOURCES) {
    assert.equal(new URL(source.url).protocol, 'https:');
    if (source.enabled === false) assert.ok(source.disabledReason);
    if (source.id.startsWith('vertical-')) {
      assert.equal(source.kind, 'pricing', `${source.id} must have kind 'pricing'`);
      assert.ok(source.provider, `${source.id} must declare provider`);
    }
  }
});
