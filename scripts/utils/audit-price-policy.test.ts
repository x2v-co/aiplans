import test from 'node:test';
import assert from 'node:assert/strict';
import { isExplicitlyUnverifiedPrice, isOpenRouterPublishedFree, isVerifiedFreeOutput } from './audit-price-policy';

test('only deliberately withheld prices become verification warnings', () => {
  const row = {input_price_per_1m:null,output_price_per_1m:null,last_verified:null,notes:'[needs-verification] base unknown'};
  assert.equal(isExplicitlyUnverifiedPrice(row), true);
  assert.equal(isExplicitlyUnverifiedPrice({...row, notes:null}), false);
  assert.equal(isExplicitlyUnverifiedPrice({...row, input_price_per_1m:0}), false);
  assert.equal(isExplicitlyUnverifiedPrice({...row, last_verified:'2026-10-15'}), false);
});

test('SubQ free output exception cannot hide zero input or another channel error', () => {
  assert.equal(isVerifiedFreeOutput('subq-snap','subq',0.04), true);
  assert.equal(isVerifiedFreeOutput('subq-snap','subq',0), false);
  assert.equal(isVerifiedFreeOutput('subq-snap','subq',0.05), false);
  assert.equal(isVerifiedFreeOutput('subq-snap','openrouter',0.04), false);
  assert.equal(isVerifiedFreeOutput('other','subq',0.04), false);
  assert.equal(isVerifiedFreeOutput('scaledown-summarize','openrouter',0.04), true);
  assert.equal(isVerifiedFreeOutput('scaledown-extract','openrouter',0), false);
  assert.equal(isVerifiedFreeOutput('scaledown-extract','scaledown',0.04), false);
});

test('OpenRouter explicit 0/0 is published free; null or one-sided zero is not', () => {
  assert.equal(isOpenRouterPublishedFree('openrouter', 0, 0), true);
  assert.equal(isOpenRouterPublishedFree('openrouter', null, null), false);
  assert.equal(isOpenRouterPublishedFree('openrouter', 0, null), false);
  assert.equal(isOpenRouterPublishedFree('openrouter', null, 0), false);
  assert.equal(isOpenRouterPublishedFree('openrouter', 0, 1.2), false);
  assert.equal(isOpenRouterPublishedFree('openrouter', 0.5, 0), false);
  assert.equal(isOpenRouterPublishedFree('together-ai', 0, 0), false);
  assert.equal(isOpenRouterPublishedFree(undefined, 0, 0), false);
});

test('Toolcall Fast free output requires the exact OpenRouter model and verified input price', () => {
  const model = 'scaledown-toolcall-fast';
  assert.equal(isVerifiedFreeOutput(model, 'openrouter', 0.04), true);
  for (const input of [null, 0, -1, 0.05]) assert.equal(isVerifiedFreeOutput(model, 'openrouter', input), false);
  assert.equal(isVerifiedFreeOutput(model, 'scaledown', 0.04), false);
  assert.equal(isVerifiedFreeOutput('scaledown-toolcall-fast-free', 'openrouter', 0.04), false);
});
