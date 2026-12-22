import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCatalogNoteLines } from '../components/pricing-facts-layout';
import { catalogForKind } from './ai-vertical-catalog';
import { localizedCatalogNotes } from './model-description-locale';

const SUNO_PRICING_URL = 'https://suno.com/pricing';
const SUNO_SPIN_HELP_URL = 'https://help.suno.com/en/articles/15345601';
const EXPECTED_PRICING =
  'Subscription: Free 50 credits/day; Pro $8/mo (2,500 credits); Premier $24/mo (10,000 credits), billed annually';
const ORIGINAL_NOTE =
  'Official plan prices (annual billing) checked 2026-10-15; no public per-song API price.';

const sunoEntries = catalogForKind('music-model').filter(entry => entry.slug === 'suno');
const item = sunoEntries[0]!;

test('suno catalog entry preserves slug, verification date, pricing, and includes Spin help source', () => {
  assert.equal(sunoEntries.length, 1);
  assert.ok(item);
  assert.equal(item.slug, 'suno');
  assert.equal(item.kind, 'music-model');
  assert.equal(item.lastVerified, '2026-10-15');
  assert.equal(item.verifiedAt, '2026-10-15');
  assert.equal(item.pricing, EXPECTED_PRICING);

  const urls = item.sourceUrls?.map(source => source.url) ?? [];
  assert.ok(urls.includes(SUNO_PRICING_URL));
  assert.ok(urls.includes(SUNO_SPIN_HELP_URL));
});

test('suno notes and descriptionZh document existing plan note and Suno Spin monthly allowance', () => {
  assert.ok(item.notes);
  assert.ok(item.descriptionZh);

  assert.ok(item.notes.includes(ORIGINAL_NOTE), 'notes missing original plan note');
  for (const snippet of [
    'Spin',
    'about 30 minutes',
    '2–4 hours',
    '5–9 hours',
    '2026-12-21',
    'mobile',
  ]) {
    assert.ok(item.notes.includes(snippet), `notes missing: ${snippet}`);
  }

  for (const snippet of [
    'Spin',
    '30 分钟',
    '2–4 小时',
    '5–9 小时',
    '2026-12-21',
  ]) {
    assert.ok(item.descriptionZh.includes(snippet), `descriptionZh missing: ${snippet}`);
  }
});

test('localizedCatalogNotes selects descriptionZh for zh and notes for en', () => {
  assert.equal(localizedCatalogNotes(item, 'zh'), item.descriptionZh);
  assert.equal(localizedCatalogNotes(item, 'en'), item.notes);
});

test('parseCatalogNoteLines parses Suno Spin allowance lines as bullets in both en and zh', () => {
  assert.ok(item.notes);
  assert.ok(item.descriptionZh);

  const enBullets = parseCatalogNoteLines(item.notes).filter(line => line.kind === 'bullet');
  assert.equal(enBullets.length, 4);
  assert.deepEqual(
    enBullets.slice(0, 3).map(line => line.heading),
    ['Free', 'Pro', 'Premier'],
  );
  assert.ok(enBullets[0].body.includes('about 30 minutes'));
  assert.ok(enBullets[1].body.includes('2–4 hours'));
  assert.ok(enBullets[2].body.includes('5–9 hours'));

  const zhBullets = parseCatalogNoteLines(item.descriptionZh).filter(line => line.kind === 'bullet');
  assert.equal(zhBullets.length, 4);
  assert.deepEqual(
    zhBullets.slice(0, 3).map(line => line.heading),
    ['Free', 'Pro', 'Premier'],
  );
  assert.ok(zhBullets[0].body.includes('30 分钟'));
  assert.ok(zhBullets[1].body.includes('2–4 小时'));
  assert.ok(zhBullets[2].body.includes('5–9 小时'));
});
