import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aggregateBatchesV2,
  applyMultiplier,
  blendedPricePerMTok,
  blendedPricePerMTokV2,
  detectShadowWeightDrift,
  displayBoundsFromFloat,
  effectiveMonthlyCapV2,
  measuredBatchV2,
  measuredQuota,
  meterInterval,
  orderOfMagnitude,
  projectBatchToTargetMix,
  realUnitPrice,
  STANDARD_MIXES_V2,
  STANDARD_SCHEDULES,
  toRange,
  weeklyToCalendarMonth,
  weeklyToMonthly,
  WEEKS_PER_CALENDAR_MONTH,
  windowToWeekly,
  windowToWeeklyV2,
  type BatchMeasurementV2,
  type ListPricesV2,
  type Measurement,
} from './engine';

// Synthetic arithmetic fixtures, not vendor plan data or prices.
const prices = { input: 8, cachedInput: 2, output: 16 };
const coding = { cacheReadPct: 97, inputPct: 2.5, outputPct: 0.5 };
const chat = { cacheReadPct: 0, inputPct: 75, outputPct: 25 };
const sample: Measurement = {
  tokensConsumed: { input: 1e6, cachedInput: 2e6, output: 0.5e6 },
  listPrices: prices, mix: chat, quotaPctBefore: 10, quotaPctAfter: 20, windowKind: 'weekly',
};
function close(actual: number, expected: number, relTol = 1e-12) {
  assert.ok(Math.abs(actual - expected) <= Math.max(1, Math.abs(expected)) * relTol, `${actual} != ${expected}`);
}

// =============================================================================
// v1 Regression Tests (must remain 100% intact)
// =============================================================================

test('blends mutually exclusive percentages using USD per million tokens', () => {
  close(blendedPricePerMTok(prices, coding), 2.22);
  close(blendedPricePerMTok(prices, chat), 10);
  assert.equal(blendedPricePerMTok(prices, { cacheReadPct: 100, inputPct: 0, outputPct: 0 }), 2);
  assert.equal(blendedPricePerMTok({ input: 0, cachedInput: 0, output: 0 }, chat), 0);
});

test('rejects invalid prices and workload percentages', () => {
  for (const invalid of [-1, NaN, Infinity]) {
    for (const key of ['input', 'cachedInput', 'output']) {
      assert.throws(() => blendedPricePerMTok({ ...prices, [key]: invalid }, chat), RangeError);
    }
    assert.throws(() => blendedPricePerMTok(prices, { ...chat, outputPct: invalid }), RangeError);
  }
  for (const outputPct of [0.25, 24, 26, 101]) {
    assert.throws(() => blendedPricePerMTok(prices, { ...chat, outputPct }), /sum/);
  }
});

test('full utilization unit price and exactly four weeks per month', () => {
  close(realUnitPrice(24, 120e6), 0.2);
  assert.equal(realUnitPrice(0, 120e6), 0);
  assert.equal(weeklyToMonthly(30e6), 120e6);
  assert.equal(windowToWeekly(120, 'monthly'), 30);
  assert.equal(windowToWeekly(30, 'weekly'), 30);
  assert.equal(windowToWeekly(5, 'daily', 3), 15);
  assert.equal(windowToWeekly(5, '5h', 6), 30);
  for (const window of ['daily', '5h'] as const) {
    assert.throws(() => windowToWeekly(5, window), /explicit windowsPerWeek/);
    for (const count of [0, -1, NaN, Infinity]) assert.throws(() => windowToWeekly(5, window, count), RangeError);
  }
});

test('invalid unit price denominators and nonfinite inputs fail', () => {
  for (const invalid of [0, -1, NaN, Infinity]) assert.throws(() => realUnitPrice(24, invalid), RangeError);
  for (const invalid of [-1, NaN, Infinity]) {
    assert.throws(() => realUnitPrice(invalid, 1e6), RangeError);
    assert.throws(() => weeklyToMonthly(invalid), RangeError);
    assert.throws(() => windowToWeekly(invalid, 'weekly'), RangeError);
  }
});

test('measurement exposes each list-value step and propagates rounding on BOTH readings', () => {
  const result = measuredQuota(sample);
  assert.equal(result.consumedValueUsd, 20);
  close(result.usdPerPct.low, 20 / 11);
  close(result.usdPerPct.high, 20 / 9);
  close(result.windowValueUsd.low, 2000 / 11);
  assert.deepEqual(result.windowValueUsd, result.weeklyValueUsd);
  close(result.monthlyValueUsd.high, 8000 / 9);
  close(result.low, 8000 / 11 / 10 * 1e6);
  close(result.high, 8000 / 9 / 10 * 1e6);
  assert.ok(result.low < 80e6 && result.high > 80e6);
});

test('zero rounding uncertainty returns a point estimate; custom uncertainty widens it', () => {
  const exact = measuredQuota({ ...sample, pctRoundingUncertainty: 0 });
  assert.equal(exact.low, 80e6);
  assert.equal(exact.high, 80e6);
  const wider = measuredQuota({ ...sample, pctRoundingUncertainty: 1 });
  close(wider.low, 800e6 / 12);
  close(wider.high, 800e6 / 8);
});

test('percentage rounding is clipped to the valid 0..100 meter range', () => {
  const zero = measuredQuota({ ...sample, quotaPctBefore: 0 });
  close(zero.usdPerPct.low, 20 / 20.5);
  close(zero.usdPerPct.high, 20 / 19);
  const full = measuredQuota({ ...sample, quotaPctBefore: 90, quotaPctAfter: 100 });
  close(full.usdPerPct.low, 20 / 10.5);
  close(full.usdPerPct.high, 20 / 9);
});

test('short windows use only caller-supplied assumptions; monthly windows stay monthly', () => {
  const exact = { ...sample, pctRoundingUncertainty: 0 };
  for (const windowKind of ['daily', '5h'] as const) {
    assert.throws(() => measuredQuota({ ...exact, windowKind }), /windowsPerWeek/);
    assert.equal(measuredQuota({ ...exact, windowKind, windowsPerWeek: 2 }).low, 160e6);
  }
  const monthly = measuredQuota({ ...exact, windowKind: 'monthly' });
  assert.equal(monthly.low, 20e6);
  assert.equal(monthly.weeklyValueUsd.low, 50);
  assert.equal(monthly.monthlyValueUsd.low, 200);
});

test('converting list value to target mix is distinct from extrapolating raw measured tokens', () => {
  const result = measuredQuota({ ...sample, mix: coding, pctRoundingUncertainty: 0 });
  close(result.low, 800 / 2.22 * 1e6);
  assert.notEqual(result.low, 3.5e6 / 0.1 * 4);
});

test('zero/negative consumption deltas, resets and uncertainty spanning zero are rejected', () => {
  for (const after of [10, 9, 0]) assert.throws(() => measuredQuota({ ...sample, quotaPctAfter: after }), /delta/);
  for (const after of [10.5, 11]) assert.throws(() => measuredQuota({ ...sample, quotaPctAfter: after }), /rounding uncertainty/);
  for (const invalid of [-1, 101, NaN, Infinity]) {
    assert.throws(() => measuredQuota({ ...sample, quotaPctAfter: invalid }), RangeError);
    assert.throws(() => measuredQuota({ ...sample, quotaPctBefore: invalid }), RangeError);
  }
  for (const invalid of [-1, NaN, Infinity]) assert.throws(() => measuredQuota({ ...sample, pctRoundingUncertainty: invalid }), RangeError);
});

test('no consumed worth or zero blended price cannot produce a usable token estimate', () => {
  const zero = { input: 0, cachedInput: 0, output: 0 };
  assert.throws(() => measuredQuota({ ...sample, tokensConsumed: zero }), /consumed list value/);
  assert.throws(() => measuredQuota({ ...sample, listPrices: zero }), /blended price/);
  for (const invalid of [-1, NaN, Infinity]) {
    assert.throws(() => measuredQuota({ ...sample, tokensConsumed: { ...zero, input: invalid } }), RangeError);
  }
});

test('vendor multipliers retain their window and cannot chain across reset windows', () => {
  const twenty = applyMultiplier({ value: 100, windowKind: '5h' }, { factor: 20, windowKind: '5h' });
  assert.deepEqual(twenty, { value: 2000, windowKind: '5h' });
  assert.throws(() => applyMultiplier(twenty, { factor: 2, windowKind: 'weekly' }), /across windows/);
  assert.throws(() => applyMultiplier({ value: 100, windowKind: 'weekly' }, { factor: 20, windowKind: '5h' }), /across windows/);
  assert.deepEqual(applyMultiplier({ value: 50, windowKind: 'weekly' }, { factor: 2, windowKind: 'weekly' }), { value: 100, windowKind: 'weekly' });
  for (const factor of [0, -1, NaN, Infinity]) assert.throws(() => applyMultiplier(twenty, { factor, windowKind: '5h' }), RangeError);
});

test('display helpers round to two significant figures and label the nearest decade', () => {
  assert.deepEqual(toRange(12_345_678, 98_765_432), { low: 12e6, high: 99e6 });
  assert.deepEqual(toRange(0.001234), { low: 0.0012, high: 0.0012 });
  assert.deepEqual(toRange(0), { low: 0, high: 0 });
  assert.equal(orderOfMagnitude(12e6), '~10M');
  assert.equal(orderOfMagnitude(85e6), '~100M');
  assert.equal(orderOfMagnitude(950e6), '~1B');
  assert.equal(orderOfMagnitude(1200), '~1K');
  assert.equal(orderOfMagnitude(0.01), '~0.01');
  assert.equal(orderOfMagnitude(0), '~0');
  assert.throws(() => toRange(2, 1), /low/);
  for (const invalid of [-1, NaN, Infinity]) {
    assert.throws(() => toRange(invalid), RangeError);
    assert.throws(() => orderOfMagnitude(invalid), RangeError);
  }
});

// =============================================================================
// v2 Methodology Tests (covering Codex R1/R2/R3 & Gemini R1 counterexamples)
// =============================================================================

const pricesV2: ListPricesV2 = { input: 1, cacheRead: 0.1, cacheWrite: 1.25, cacheWriteBasis: '5m_ttl', output: 10 };

test('v2 calendar-month constant is symmetric for weekly <-> monthly and safe-integer display bounds work', () => {
  close(WEEKS_PER_CALENDAR_MONTH, 4.348125);
  const monthly = weeklyToCalendarMonth(100);
  close(monthly, 434.8125);
  close(windowToWeeklyV2(monthly, 'monthly'), 100);
  assert.deepEqual(displayBoundsFromFloat({ low: 434.8125, high: 434.8125 }), { low: 434, high: 435 });
  assert.ok(Number.isSafeInteger(displayBoundsFromFloat({ low: 100.1, high: 150.9 }).low));
});

test('v2 four-category blending blocks missing cacheWrite price when cacheWritePct > 0', () => {
  const missingCw: ListPricesV2 = { input: 3, cacheRead: 0.3, output: 15 };
  assert.equal(blendedPricePerMTokV2(missingCw, STANDARD_MIXES_V2.coding_high_cache_no_write).status, 'ok');
  assert.equal(blendedPricePerMTokV2(missingCw, STANDARD_MIXES_V2.coding_high_cache_with_write).status, 'incomplete_missing_cache_write');

  const equalsInput: ListPricesV2 = { input: 3, cacheRead: 0.3, cacheWriteBasis: 'official_equals_input', output: 15 };
  const ok = blendedPricePerMTokV2(equalsInput, STANDARD_MIXES_V2.coding_high_cache_with_write);
  assert.equal(ok.status, 'ok');
  if (ok.status === 'ok') close(ok.pricePerMTok, (3 * 2 + 0.3 * 95.5 + 3 * 2 + 15 * 0.5) / 100);
});

test('v2 meter quantization handles round, floor, ceil, exact, and beforeIsExactZero', () => {
  assert.deepEqual(meterInterval(10, 1, 'round'), { low: 9.5, high: 10.5 });
  assert.deepEqual(meterInterval(0, 1, 'floor', false), { low: 0, high: 1 });
  assert.deepEqual(meterInterval(0, 1, 'floor', true), { low: 0, high: 0 });
  assert.deepEqual(meterInterval(10, 1, 'ceil'), { low: 9, high: 10 });
  assert.deepEqual(meterInterval(10, 0, 'exact'), { low: 10, high: 10 });
});

test('Codex R2/R3 censoring counterexamples: confirmed cap yields UPPER bound only, d=0 and unknown_at_cap return censored_unbounded', () => {
  // Exact zero -> 100% confirmed capped with complete ledger of $120 -> capacity <= $120 (upper bound only)
  const capped = measuredBatchV2({
    planSlug: 'plan-a',
    servedModel: 'model-x',
    windowKind: '5h',
    scenarioId: 'chat',
    meter: { before: 0, after: 100, step: 1, quantization: 'floor', beforeIsExactZero: true, meterCapsAt100: true },
    censoring: { capStatus: 'confirmed_capped', ledgerComplete: true },
    tokensConsumed: { input: 120e6, cacheRead: 0, cacheWrite: 0, output: 0 },
    officialPriceSnapshot: { input: 1, cacheRead: 0.1, cacheWrite: 1, output: 1 },
  });
  assert.equal(capped.status, 'upper_bound_only_capped');
  if (capped.status === 'upper_bound_only_capped') {
    close(capped.minDeltaPct, 100);
    close(capped.windowValueUsdUpper!, 120);
  }

  // Codex R3 P1: round, step 1, 99 -> 100, confirmed capped => beforeMax = 99.5 => d = 100 - 99.5 = 0.5 > 0
  const capped99 = measuredBatchV2({
    planSlug: 'plan-a',
    servedModel: 'model-x',
    windowKind: '5h',
    scenarioId: 'chat',
    meter: { before: 99, after: 100, step: 1, quantization: 'round', meterCapsAt100: true },
    censoring: { capStatus: 'confirmed_capped', ledgerComplete: true },
    tokensConsumed: { input: 1e6, cacheRead: 0, cacheWrite: 0, output: 0 },
    officialPriceSnapshot: { input: 1, cacheRead: 0.1, cacheWrite: 1, output: 1 },
  });
  assert.equal(capped99.status, 'upper_bound_only_capped');
  if (capped99.status === 'upper_bound_only_capped') close(capped99.minDeltaPct, 0.5);

  // If before is 100 (or floor 99 with step 1 -> beforeMax = 100 => d = 0): must NOT divide by zero
  const cappedZeroD = measuredBatchV2({
    planSlug: 'plan-a',
    servedModel: 'model-x',
    windowKind: '5h',
    scenarioId: 'chat',
    meter: { before: 99, after: 100, step: 1, quantization: 'floor', meterCapsAt100: true },
    censoring: { capStatus: 'confirmed_capped', ledgerComplete: true },
    tokensConsumed: { input: 1e6, cacheRead: 0, cacheWrite: 0, output: 0 },
    officialPriceSnapshot: { input: 1, cacheRead: 0.1, cacheWrite: 1, output: 1 },
  });
  assert.equal(cappedZeroD.status, 'censored_unbounded');

  // Codex R3 P1: meterCapsAt100 + reading 100 + unknown_at_cap -> forbidden to emit finite lower bound
  const unknownAtCap = measuredBatchV2({
    planSlug: 'plan-a',
    servedModel: 'model-x',
    windowKind: '5h',
    scenarioId: 'chat',
    meter: { before: 0, after: 100, step: 1, quantization: 'floor', beforeIsExactZero: true, meterCapsAt100: true },
    censoring: { capStatus: 'unknown_at_cap', ledgerComplete: true },
    tokensConsumed: { input: 120e6, cacheRead: 0, cacheWrite: 0, output: 0 },
    officialPriceSnapshot: { input: 1, cacheRead: 0.1, cacheWrite: 1, output: 1 },
  });
  assert.equal(unknownAtCap.status, 'censored_unbounded');

  // Codex PR #527 P1-1: unknown_at_cap MUST fail-closed even when optional meterCapsAt100 is omitted
  const unknownAtCapOmitted = measuredBatchV2({
    planSlug: 'plan-a',
    servedModel: 'model-x',
    windowKind: '5h',
    scenarioId: 'chat',
    meter: { before: 0, after: 100, step: 1, quantization: 'round' },
    censoring: { capStatus: 'unknown_at_cap', ledgerComplete: true },
    tokensConsumed: { input: 120e6, cacheRead: 0, cacheWrite: 0, output: 0 },
    officialPriceSnapshot: { input: 1, cacheRead: 0.1, cacheWrite: 1, output: 1 },
  });
  assert.equal(unknownAtCapOmitted.status, 'censored_unbounded');
});

test('Codex PR #527 P1-2: drift detection is strictly permutation-invariant across all input orderings', () => {
  const mkMixBatch = (outputPct: number, totalUsd: number, runId: string) => {
    const inputTokens = ((100 - outputPct) / 100) * totalUsd * 1e6;
    const outputTokens = (outputPct / 100) * totalUsd * 1e6;
    return {
      independentRunId: runId,
      evaluation: measuredBatchV2({
        planSlug: 'plan-a',
        servedModel: 'model-x',
        windowKind: 'weekly',
        scenarioId: `out-${outputPct}`,
        meter: { before: 10, after: 30, step: 1, quantization: 'round' },
        censoring: { capStatus: 'confirmed_not_capped', ledgerComplete: true },
        tokensConsumed: { input: inputTokens, cacheRead: 0, cacheWrite: 0, output: outputTokens },
        officialPriceSnapshot: { input: 1, cacheRead: 1, cacheWrite: 1, output: 1 },
      }),
    };
  };

  // Case 1: output ratios 9%, 0%, 18% (0% vs 18% has L1 = 36pp >= 20pp) — all 6 permutations MUST agree
  const b9 = mkMixBatch(9, 21.5, 'r9');
  const b0 = mkMixBatch(0, 20, 'r0');
  const b18 = mkMixBatch(18, 23, 'r18');
  const perms3 = [
    [b9, b0, b18], [b9, b18, b0],
    [b0, b9, b18], [b0, b18, b9],
    [b18, b9, b0], [b18, b0, b9],
  ];
  for (const p of perms3) {
    assert.equal(detectShadowWeightDrift(p).status, 'suspected_drift');
  }

  // Case 2: [0%, 0%, 100%, 100%] vs [0%, 100%, 100%, 0%] MUST both return repeated_drift
  const z1 = mkMixBatch(0, 20, 'rz1');
  const z2 = mkMixBatch(0, 20, 'rz2');
  const h1 = mkMixBatch(100, 23, 'rh1');
  const h2 = mkMixBatch(100, 23, 'rh2');
  assert.equal(detectShadowWeightDrift([z1, z2, h1, h2]).status, 'repeated_drift');
  assert.equal(detectShadowWeightDrift([z1, h1, h2, z2]).status, 'repeated_drift');
  assert.equal(detectShadowWeightDrift([h2, z1, h1, z2]).status, 'repeated_drift');

  // Codex R2 P2: 4 distinct single-run scenarios (0%, 25%, 50%, 75%) have NO repeated retest of the same pair -> suspected_drift
  const sA = mkMixBatch(0, 20, 'rA');
  const sB = mkMixBatch(25, 24, 'rB');
  const sC = mkMixBatch(50, 28, 'rC');
  const sD = mkMixBatch(75, 32, 'rD');
  const fourSingle = detectShadowWeightDrift([sA, sB, sC, sD]);
  assert.equal(fourSingle.status, 'suspected_drift');
  assert.equal(fourSingle.repeatedSameDirection, false);
});

test('Codex PR #527 P2: projectBatchToTargetMix rejects mismatched external officialPriceSnapshot', () => {
  const snap1: ListPricesV2 = { input: 1, cacheRead: 0.1, cacheWrite: 1, output: 2 };
  const snap2: ListPricesV2 = { input: 1, cacheRead: 0.1, cacheWrite: 1, output: 1 };
  const ev = measuredBatchV2({
    planSlug: 'p',
    servedModel: 'm',
    windowKind: 'weekly',
    scenarioId: 's',
    meter: { before: 10, after: 30, step: 1, quantization: 'round' },
    censoring: { capStatus: 'confirmed_not_capped', ledgerComplete: true },
    tokensConsumed: { input: 1e6, cacheRead: 0, cacheWrite: 0, output: 0 },
    officialPriceSnapshot: snap1,
  });
  // Using bound snapshot works without passing snapshot again
  const ok = projectBatchToTargetMix({
    evaluation: ev,
    targetMix: { inputPct: 0, cacheReadPct: 0, cacheWritePct: 0, outputPct: 100 },
    driftStatus: 'compatible_with_proportional',
  });
  assert.equal(ok.status, 'extrapolated_from_official_snapshot');
  // Passing a different snapshot MUST throw
  assert.throws(() => projectBatchToTargetMix({
    evaluation: ev,
    officialPriceSnapshot: snap2,
    targetMix: { inputPct: 0, cacheReadPct: 0, cacheWritePct: 0, outputPct: 100 },
    driftStatus: 'compatible_with_proportional',
  }), /must match/);
});

test('Codex R1 & R2 drift counterexamples: 5pp rounding noise excluded, 20pp 13.95% disjoint triggers suspected_drift', () => {
  const makeBatch = (tokensInput: number, tokensOutput: number, before: number, after: number): BatchMeasurementV2 => ({
    planSlug: 'plan-a',
    servedModel: 'model-x',
    windowKind: 'weekly',
    scenarioId: 's',
    meter: { before, after, step: 1, quantization: 'round' },
    censoring: { capStatus: 'confirmed_not_capped', ledgerComplete: true },
    tokensConsumed: { input: tokensInput, cacheRead: 0, cacheWrite: 0, output: tokensOutput },
    officialPriceSnapshot: { input: 1, cacheRead: 0.1, cacheWrite: 1, output: 1 },
  });

  // Codex R1 A2 counterexample: Δ = 5pp (<10s), V = $4.1 vs $5.9 -> excluded from drift test -> insufficient_evidence
  const smallA = measuredBatchV2(makeBatch(4.1e6, 0, 10, 15));
  const smallB = measuredBatchV2(makeBatch(0, 5.9e6, 20, 25));
  const resSmall = detectShadowWeightDrift([
    { evaluation: smallA, independentRunId: 'r1' },
    { evaluation: smallB, independentRunId: 'r2' },
  ]);
  assert.equal(resSmall.status, 'insufficient_evidence');

  // Codex R2 #3 counterexample: Δ = 20pp, step 1, V = $20 vs $23 -> intervals [0.952, 1.053] & [1.095, 1.211] disjoint,
  // point spread 13.95% (<25%) -> MUST trigger suspected_drift (no state-machine gap!)
  const b1 = measuredBatchV2(makeBatch(20e6, 0, 10, 30));
  const b2 = measuredBatchV2(makeBatch(0, 23e6, 40, 60));
  const resDisjoint = detectShadowWeightDrift([
    { evaluation: b1, independentRunId: 'r1' },
    { evaluation: b2, independentRunId: 'r2' },
  ]);
  assert.equal(resDisjoint.status, 'suspected_drift');
  assert.equal(resDisjoint.alertPriority, 'normal');

  // Repeated same-direction independent runs -> repeated_drift
  const b3 = measuredBatchV2(makeBatch(20e6, 0, 10, 30));
  const b4 = measuredBatchV2(makeBatch(0, 23e6, 40, 60));
  const resRepeated = detectShadowWeightDrift([
    { evaluation: b1, independentRunId: 'r1' },
    { evaluation: b2, independentRunId: 'r2' },
    { evaluation: b3, independentRunId: 'r3' },
    { evaluation: b4, independentRunId: 'r4' },
  ]);
  assert.equal(resRepeated.status, 'repeated_drift');
});

test('Codex R3 P1 counterexample: 4pp nearby mix (100:1 price ratio) MUST NOT bypass extrapolation gate', () => {
  const snap: ListPricesV2 = { input: 1, cacheRead: 0.1, cacheWrite: 1, output: 10 };
  const obsTokens = { input: 0.25e6, cacheRead: 9.7e6, cacheWrite: 0, output: 0.05e6 }; // 10M tokens, [2.5, 97, 0, 0.5]
  const ev = measuredBatchV2({
    planSlug: 'plan-a',
    servedModel: 'model-x',
    windowKind: 'weekly',
    scenarioId: 'coding',
    meter: { before: 0, after: 10, step: 0, quantization: 'exact' },
    censoring: { capStatus: 'confirmed_not_capped', ledgerComplete: true },
    tokensConsumed: obsTokens,
    officialPriceSnapshot: snap,
  });
  assert.equal(ev.status, 'finite');
  const nearbyTarget = { inputPct: 2.5, cacheReadPct: 95, cacheWritePct: 0, outputPct: 2.5 }; // L1 = 4pp

  // Compatible -> extrapolates using official snapshot Q (0.370), giving ~46.49M, NOT 100M!
  const compat = projectBatchToTargetMix({
    evaluation: ev,
    officialPriceSnapshot: snap,
    targetMix: nearbyTarget,
    driftStatus: 'compatible_with_proportional',
  });
  assert.equal(compat.status, 'extrapolated_from_official_snapshot');
  if (compat.status === 'extrapolated_from_official_snapshot') {
    close(compat.windowTokens.low, 100e6 * (0.172 / 0.370), 1e-9);
    assert.equal(compat.eligibleForDeterministicRecommendation, true);
  }

  // Insufficient evidence -> still extrapolates for reference but NOT eligible for deterministic recommendation
  const insuff = projectBatchToTargetMix({
    evaluation: ev,
    officialPriceSnapshot: snap,
    targetMix: nearbyTarget,
    driftStatus: 'insufficient_evidence',
  });
  assert.equal(insuff.status, 'extrapolated_from_official_snapshot');
  if (insuff.status === 'extrapolated_from_official_snapshot') {
    assert.equal(insuff.eligibleForDeterministicRecommendation, false);
  }

  // Repeated drift -> blocked even for 4pp nearby mix
  const blocked = projectBatchToTargetMix({
    evaluation: ev,
    officialPriceSnapshot: snap,
    targetMix: nearbyTarget,
    driftStatus: 'repeated_drift',
  });
  assert.equal(blocked.status, 'blocked');

  // Exact same mix -> native reuse works even if cacheWrite price is missing in officialPriceSnapshot!
  const evNoCwPrice = measuredBatchV2({
    planSlug: 'plan-a',
    servedModel: 'model-x',
    windowKind: 'weekly',
    scenarioId: 'coding-cw',
    meter: { before: 0, after: 10, step: 0, quantization: 'exact' },
    censoring: { capStatus: 'confirmed_not_capped', ledgerComplete: true },
    tokensConsumed: { input: 0.2e6, cacheRead: 9.55e6, cacheWrite: 0.2e6, output: 0.05e6 },
    officialPriceSnapshot: { input: 1, cacheRead: 0.1, output: 10 }, // cacheWrite missing
  });
  const nativeReuse = projectBatchToTargetMix({
    evaluation: evNoCwPrice,
    officialPriceSnapshot: { input: 1, cacheRead: 0.1, output: 10 },
    targetMix: STANDARD_MIXES_V2.coding_high_cache_with_write,
    driftStatus: 'repeated_drift',
  });
  assert.equal(nativeReuse.status, 'native_exact_mix');
});

test('v2 aggregator excludes coarse batches from envelope when non-coarse exist, and returns coarse_only otherwise', () => {
  const mk = (before: number, after: number, tokens: number) => measuredBatchV2({
    planSlug: 'p',
    servedModel: 'm',
    windowKind: 'weekly',
    scenarioId: 's',
    meter: { before, after, step: 1, quantization: 'round' },
    censoring: { capStatus: 'confirmed_not_capped', ledgerComplete: true },
    tokensConsumed: { input: tokens, cacheRead: 0, cacheWrite: 0, output: 0 },
    officialPriceSnapshot: pricesV2,
  });

  const coarse = mk(10, 12, 2e6); // Δ=2 (coarse), high bound = 200M / 1 = 200M
  const std1 = mk(10, 30, 20e6);  // Δ=20 (high_precision), [95.24M, 105.26M]
  const std2 = mk(30, 50, 20e6);

  const agg = aggregateBatchesV2([coarse, std1, std2]);
  assert.equal(agg.status, 'ok');
  assert.equal(agg.excludedCounts.coarseExcludedFromEnvelope, 1);
  assert.ok(agg.envelopeTokens!.high < 110e6); // coarse 200M did not blow up upper bound

  const aggCoarseOnly = aggregateBatchesV2([coarse]);
  assert.equal(aggCoarseOnly.status, 'coarse_only');
  assert.equal(aggCoarseOnly.precisionGrade, 'coarse');
});

test('v2 effectiveMonthlyCapV2 enforces physical schedule limits and nulls low bound under partial coverage', () => {
  // Invalid physical schedule rejected
  assert.throws(() => effectiveMonthlyCapV2({
    measuredWindows: [{ windowKind: '5h', tokensRange: { low: 10e6, high: 12e6 } }],
    knownActiveWindows: ['5h'],
    schedule: { id: 'custom', active5hWindowsPerActiveDay: 5, activeDaysPerWeek: 5 },
  }), RangeError);
  assert.throws(() => effectiveMonthlyCapV2({
    measuredWindows: [{ windowKind: 'daily', tokensRange: { low: 10e6, high: 12e6 } }],
    knownActiveWindows: ['daily'],
    schedule: { id: 'custom', active5hWindowsPerActiveDay: 2, activeDaysPerWeek: 8 },
  }), RangeError);

  // Complete coverage with overlapping 5h and weekly windows: both appear in possibleBindingWindows
  // 5h: 100M-180M projected, weekly: 120M-150M projected => intersection 100M-150M
  const factor5h = STANDARD_SCHEDULES.workday.active5hWindowsPerActiveDay * STANDARD_SCHEDULES.workday.activeDaysPerWeek * WEEKS_PER_CALENDAR_MONTH;
  const complete = effectiveMonthlyCapV2({
    measuredWindows: [
      { windowKind: '5h', tokensRange: { low: 100e6 / factor5h, high: 180e6 / factor5h } },
      { windowKind: 'weekly', tokensRange: { low: 120e6 / WEEKS_PER_CALENDAR_MONTH, high: 150e6 / WEEKS_PER_CALENDAR_MONTH } },
    ],
    knownActiveWindows: ['5h', 'weekly'],
    schedule: STANDARD_SCHEDULES.workday,
  });
  assert.equal(complete.coverage, 'complete');
  close(complete.effectiveTokens.low!, 100e6, 1e-9);
  close(complete.effectiveTokens.high!, 150e6, 1e-9);
  assert.deepEqual(complete.possibleBindingWindows.sort(), ['5h', 'weekly']);

  // Codex R2 P1·A2: partial coverage (daily unmeasured) -> low MUST be null, high = 150M
  const partial = effectiveMonthlyCapV2({
    measuredWindows: [
      { windowKind: 'weekly', tokensRange: { low: 120e6 / WEEKS_PER_CALENDAR_MONTH, high: 150e6 / WEEKS_PER_CALENDAR_MONTH } },
    ],
    knownActiveWindows: ['daily', 'weekly'],
    schedule: STANDARD_SCHEDULES.workday,
  });
  assert.equal(partial.coverage, 'partial');
  assert.equal(partial.effectiveTokens.low, null);
  close(partial.effectiveTokens.high!, 150e6, 1e-9);
  assert.ok(partial.possibleBindingWindows.includes('unmeasured_window'));
});
