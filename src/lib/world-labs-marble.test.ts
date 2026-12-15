import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogForKind } from './ai-vertical-catalog';
import { localizedCatalogNotes } from './model-description-locale';

const marble = catalogForKind('world-model').find(item => item.slug === 'world-labs-marble')!;
const source = 'https://docs.worldlabs.ai/discontinuation';

test('Marble pages show the sourced purchase cutoff and shutdown timeline in each locale', () => {
  assert.ok(marble);
  const en = localizedCatalogNotes(marble, 'en')!;
  const zh = localizedCatalogNotes(marble, 'zh')!;
  assert.equal(en, marble.notes);
  assert.equal(zh, marble.descriptionZh);
  assert.notEqual(zh, en);
  for (const note of [en, zh]) {
    for (const date of ['2026-12-08', '2027-01-08', '2027-02-28']) assert.ok(note.includes(date));
    assert.ok(note.includes(source));
    assert.ok(note.includes('cdn.marble.worldlabs.ai'));
  }
  assert.match(en, /new accounts can no longer be created/);
  assert.match(en, /2026-12-08, Marble plan changes and credit purchases have ended/);
  assert.match(en, /API credit purchases and auto-refill have also ended/);
  assert.match(en, /no longer renew but remain active until their current billing period ends/);
  assert.match(en, /Marble and the Marble API will shut down on 2027-01-08/);
  assert.match(en, /2027-02-28, after which all account content will be deleted/);
  assert.match(zh, /无法创建新账号/);
  assert.match(zh, /2026-12-08 起，Marble 已停止套餐变更和积分购买/);
  assert.match(zh, /API 平台已停止 API 积分购买和自动充值/);
  assert.match(zh, /不再续费，但在当前计费周期结束前仍有效/);
  assert.match(zh, /Marble 和 Marble API 将于 2027-01-08 停运/);
  assert.match(zh, /2027-02-28，之后全部账号内容将被删除/);
  assert.ok(marble.sourceUrls?.some(item => item.url === source && item.publisher === 'World Labs'));
  assert.equal(marble.lastVerified, '2026-12-15');
});

test('Marble keeps its existing identity, available status, pricing and tiers before shutdown', () => {
  assert.equal(marble.slug, 'world-labs-marble');
  assert.equal(marble.url, 'https://docs.worldlabs.ai/api/pricing');
  assert.equal(marble.status, 'available');
  assert.equal(marble.pricing, 'API 1.0/1.1 world: 1,500 credits ≈ $1.20/world');
  assert.equal(marble.pricePerUnit, 1.2);
  assert.equal(marble.currency, 'USD');
  assert.equal(marble.billingUnit, 'per_world');
  assert.equal(marble.priceStatus, 'priced');
  assert.equal(marble.verifiedAt, '2026-10-15');
  assert.deepEqual(marble.planTiers, [
    { name: 'Free', price: 0, currency: 'USD', credits: 7000 },
    { name: 'Standard', price: 20, currency: 'USD', credits: 20000, note: 'Per month.' },
    { name: 'Pro', price: 35, currency: 'USD', credits: 40000, note: 'Per month; commercial license.' },
    { name: 'Max', price: 95, currency: 'USD', credits: 120000, note: 'Per month.' },
    { name: 'API', price: 1, currency: 'USD', credits: 1250, note: 'Minimum purchase $5; API credits only.' },
  ]);
});
