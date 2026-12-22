import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNormalizedModelSlugCandidates,
  pickUniqueCanonicalSlug,
} from './model-slug-normalization';

test('generates vendor-prefix and dot/hyphen version variants for Claude 5.x/6.x slugs', () => {
  const fromPrefixed = buildNormalizedModelSlugCandidates('anthropic-claude-opus-5-7');
  assert.ok(fromPrefixed.includes('claude-opus-5.7'));
  assert.ok(fromPrefixed.includes('claude-opus-5-7'));
  assert.ok(fromPrefixed.includes('anthropic-claude-opus-5.7'));
  assert.ok(!fromPrefixed.includes('anthropic-claude-opus-5-7'));

  const fromShort = buildNormalizedModelSlugCandidates('claude-opus-5.5');
  assert.ok(fromShort.includes('anthropic-claude-opus-5-5'));
  assert.ok(fromShort.includes('anthropic-claude-opus-5.5'));
  assert.ok(fromShort.includes('claude-opus-5-5'));
  assert.ok(!fromShort.includes('claude-opus-5.5'));
});

test('supports case-folding and other major model families', () => {
  assert.ok(buildNormalizedModelSlugCandidates('Claude-Opus-5.6').includes('claude-opus-5.6'));
  assert.ok(buildNormalizedModelSlugCandidates('glm-5-4').includes('z-ai-glm-5-4'));
  assert.ok(buildNormalizedModelSlugCandidates('glm-5-4').includes('glm-5.4'));
  assert.ok(buildNormalizedModelSlugCandidates('google-gemini-gemini-4-0').includes('gemini-4.0'));
  assert.ok(buildNormalizedModelSlugCandidates('openai-gpt-6-2').includes('gpt-6.2'));
});

test('rejects router aliases, glued slugs, slashes, and empty inputs', () => {
  assert.deepEqual(buildNormalizedModelSlugCandidates(''), []);
  assert.deepEqual(buildNormalizedModelSlugCandidates('~anthropic-claude-opus-5-6'), []);
  assert.deepEqual(buildNormalizedModelSlugCandidates('anthropic/claude-opus-5-6'), []);
  assert.deepEqual(buildNormalizedModelSlugCandidates('kimi-k2-thinkingkimi-k2-instruct'), []);
});

test('pickUniqueCanonicalSlug returns the sole canonical target and fails closed on ambiguity', () => {
  assert.equal(
    pickUniqueCanonicalSlug('anthropic-claude-opus-5-7', ['claude-opus-5.7']),
    'claude-opus-5.7',
  );
  // Ambiguous matches -> null (strict 404, never guess)
  assert.equal(
    pickUniqueCanonicalSlug('anthropic-claude-opus-5-7', ['claude-opus-5.7', 'claude-opus-5-7']),
    null,
  );
  // Router aliases and legacy redirect sources are excluded to prevent noindex/2-hop chains
  assert.equal(
    pickUniqueCanonicalSlug('claude-opus-5-5', ['~anthropic-claude-opus-5-5']),
    null,
  );
  assert.equal(
    pickUniqueCanonicalSlug('claude-opus-5-6', ['anthropic-claude-opus-5-6']),
    null,
  );
});
