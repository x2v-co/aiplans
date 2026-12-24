import assert from 'node:assert/strict';
import test from 'node:test';
import { countCsp7Solutions, generateCsp7Probe, verifyCsp7Response } from './csp-probe';

const SEED_A = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const SEED_B = 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210';

test('CSP7 generator is deterministic, has unique solution across 7!=5040, and 100% irreducible constraints', () => {
  for (const [seed, locale] of [[SEED_A, 'en'], [SEED_A, 'zh'], [SEED_B, 'en'], [SEED_B, 'zh']] as const) {
    const p1 = generateCsp7Probe(seed, locale);
    const p2 = generateCsp7Probe(seed, locale);
    assert.deepEqual(p1, p2);
    assert.equal(p1.items.length, 7);
    assert.equal(p1.solution.length, 7);
    assert.equal(countCsp7Solutions(p1.constraints), 1, `expected unique solution for ${seed}/${locale}`);

    // Removing any single constraint must admit >1 solution (100% irreducible)
    for (let i = 0; i < p1.constraints.length; i++) {
      const reduced = [...p1.constraints.slice(0, i), ...p1.constraints.slice(i + 1)];
      assert.ok(countCsp7Solutions(reduced) > 1, `constraint ${i} was redundant for ${seed}/${locale}`);
    }
  }
});

test('CSP7 verifier classifies all 5 outcome states and strips <think> tags', () => {
  const probe = generateCsp7Probe(SEED_A, 'en');
  const validJson = JSON.stringify(probe.solution);

  assert.equal(verifyCsp7Response(probe, validJson).status, 'completed_valid');
  assert.equal(
    verifyCsp7Response(probe, `<think>solving constraints...</think>\n${validJson}`).status,
    'completed_valid',
  );

  // Swap two items -> logic_mismatch
  const wrongOrder = [...probe.solution];
  [wrongOrder[0], wrongOrder[1]] = [wrongOrder[1], wrongOrder[0]];
  const wrongRes = verifyCsp7Response(probe, JSON.stringify(wrongOrder));
  assert.equal(wrongRes.status, 'logic_mismatch');
  assert.ok(wrongRes.violatedConstraintIndices.length > 0);

  // Prose leak
  assert.equal(
    verifyCsp7Response(probe, `Here is the answer: ${validJson}`).status,
    'format_violation_prose_leak',
  );

  // Truncated
  assert.equal(
    verifyCsp7Response(probe, validJson.slice(0, 12)).status,
    'truncated',
  );
  assert.equal(
    verifyCsp7Response(probe, validJson, { finishReason: 'max_tokens' }).status,
    'truncated',
  );

  // Upstream error
  assert.equal(
    verifyCsp7Response(probe, '', { upstreamError: true }).status,
    'upstream_error',
  );
});
