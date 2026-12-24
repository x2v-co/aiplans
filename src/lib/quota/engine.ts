/** Prices are USD per million tokens; mixes are percentages, not fractions. */
export type ListPrices = { input: number; cachedInput: number; output: number };
export type TokenCounts = { input: number; cachedInput: number; output: number };
export type UsageMix = { cacheReadPct: number; inputPct: number; outputPct: number };
export type WindowKind = '5h' | 'daily' | 'weekly' | 'monthly';
export type Range = { low: number; high: number };

/** Calendar-average weeks per month: 365.2425 / 12 / 7 = 4.348125. */
export const WEEKS_PER_CALENDAR_MONTH = 365.2425 / 12 / 7;
export const MAX_5H_WINDOWS_PER_DAY = 24 / 5; // 4.8
export const MAX_DAYS_PER_WEEK = 7;

function nonnegative(value: number, name: string): number {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${name} must be finite and nonnegative`);
  return value;
}

function positive(value: number, name: string): number {
  nonnegative(value, name);
  if (value === 0) throw new RangeError(`${name} must be positive`);
  return value;
}

// =============================================================================
// v1 API (preserved for backward compatibility with existing estimates & tests)
// =============================================================================

export function blendedPricePerMTok(prices: ListPrices, mix: UsageMix): number {
  for (const key of ['input', 'cachedInput', 'output'] as const) nonnegative(prices[key], key);
  for (const key of ['cacheReadPct', 'inputPct', 'outputPct'] as const) nonnegative(mix[key], key);
  if (Math.abs(mix.cacheReadPct + mix.inputPct + mix.outputPct - 100) > 1e-9) {
    throw new RangeError('Mix percentages must sum to 100');
  }
  return (prices.cachedInput * mix.cacheReadPct + prices.input * mix.inputPct + prices.output * mix.outputPct) / 100;
}

/** Full utilization, with a comparison month defined as exactly four weeks (v1 legacy). */
export function realUnitPrice(monthlyFeeUsd: number, usableTokensPerMonth: number): number {
  return nonnegative(monthlyFeeUsd, 'monthlyFeeUsd') / positive(usableTokensPerMonth, 'usableTokensPerMonth') * 1e6;
}

/** v1 legacy: exactly 4 weeks per month. For v2 calendar-month projection use weeklyToCalendarMonth. */
export function weeklyToMonthly(value: number): number {
  return nonnegative(value, 'weekly value') * 4;
}

/** v1 legacy: divides monthly by 4. For v2 use windowToWeeklyV2. */
export function windowToWeekly(value: number, windowKind: WindowKind, windowsPerWeek?: number): number {
  nonnegative(value, 'window value');
  switch (windowKind) {
    case 'weekly': return value;
    case 'monthly': return value / 4;
    case '5h':
    case 'daily':
      if (windowsPerWeek === undefined) throw new RangeError(`${windowKind} requires an explicit windowsPerWeek assumption`);
      return value * positive(windowsPerWeek, 'windowsPerWeek');
    default: throw new RangeError('Unknown window kind');
  }
}

export type Measurement = {
  tokensConsumed: TokenCounts; // Mutually exclusive categories; cachedInput is not also input.
  listPrices: ListPrices;
  mix: UsageMix; // Target comparison workload, separate from the measured workload.
  quotaPctBefore: number; // Percentage CONSUMED, within one reset window.
  quotaPctAfter: number;
  windowKind: WindowKind;
  windowsPerWeek?: number;
  pctRoundingUncertainty?: number; // ± percentage points on EACH reading; default ±0.5.
};

/** v1 legacy: top-level range is monthly tokens; intermediate USD ranges remain inspectable. */
export function measuredQuota(measurement: Measurement): Range & {
  consumedValueUsd: number;
  usdPerPct: Range;
  windowValueUsd: Range;
  weeklyValueUsd: Range;
  monthlyValueUsd: Range;
} {
  const { tokensConsumed, listPrices, mix, quotaPctBefore: before, quotaPctAfter: after } = measurement;
  for (const pct of [before, after]) {
    nonnegative(pct, 'quota percentage');
    if (pct > 100) throw new RangeError('Quota percentage must be <= 100');
  }
  positive(after - before, 'quota percentage delta');
  const uncertainty = nonnegative(measurement.pctRoundingUncertainty ?? 0.5, 'rounding uncertainty');
  const minDelta = Math.max(0, after - uncertainty) - Math.min(100, before + uncertainty);
  const maxDelta = Math.min(100, after + uncertainty) - Math.max(0, before - uncertainty);
  positive(minDelta, 'delta after rounding uncertainty (use a larger measurement)');
  const blendedPrice = positive(blendedPricePerMTok(listPrices, mix), 'blended price');
  for (const key of ['input', 'cachedInput', 'output'] as const) nonnegative(tokensConsumed[key], key);
  const consumedValueUsd = positive(
    (tokensConsumed.input * listPrices.input + tokensConsumed.cachedInput * listPrices.cachedInput + tokensConsumed.output * listPrices.output) / 1e6,
    'consumed list value',
  );
  const usdPerPct = { low: consumedValueUsd / maxDelta, high: consumedValueUsd / minDelta };
  const map = (range: Range, fn: (value: number) => number): Range => ({ low: fn(range.low), high: fn(range.high) });
  const windowValueUsd = map(usdPerPct, (value) => value * 100);
  const weeklyValueUsd = map(windowValueUsd, (value) => windowToWeekly(value, measurement.windowKind, measurement.windowsPerWeek));
  const monthlyValueUsd = map(weeklyValueUsd, weeklyToMonthly);
  return {
    ...map(monthlyValueUsd, (value) => value / blendedPrice * 1e6),
    consumedValueUsd, usdPerPct, windowValueUsd, weeklyValueUsd, monthlyValueUsd,
  };
}

/** Keep the window attached to the result so subsequent multipliers cannot cross windows. */
export function applyMultiplier(
  quota: { value: number; windowKind: WindowKind },
  multiplier: { factor: number; windowKind: WindowKind },
): { value: number; windowKind: WindowKind } {
  if (quota.windowKind !== multiplier.windowKind) throw new RangeError('Cannot chain multipliers across windows');
  return {
    value: nonnegative(quota.value, 'quota') * positive(multiplier.factor, 'multiplier'),
    windowKind: quota.windowKind,
  };
}

/** Display only: retain unrounded values for calculations and persistence. */
export function toRange(low: number, high: number = low): Range {
  nonnegative(low, 'low');
  nonnegative(high, 'high');
  if (low > high) throw new RangeError('low must be <= high');
  return { low: Number(low.toPrecision(2)), high: Number(high.toPrecision(2)) };
}

export function orderOfMagnitude(value: number): string {
  nonnegative(value, 'value');
  if (value === 0) return '~0';
  const exponent = Math.round(Math.log10(value));
  const unit = exponent >= 12 ? 12 : exponent >= 9 ? 9 : exponent >= 6 ? 6 : exponent >= 3 ? 3 : 0;
  const suffix = { 0: '', 3: 'K', 6: 'M', 9: 'B', 12: 'T' }[unit];
  return `~${Number((10 ** (exponent - unit)).toPrecision(2))}${suffix}`;
}

// =============================================================================
// v2 Methodology API (four-category tokens, quantization, censoring, drift,
// multi-batch aggregation, calendar-month projection, binding constraints)
// =============================================================================

export type CacheWriteBasis = '5m_ttl' | '1h_ttl' | 'official_equals_input' | 'unknown';

export type ListPricesV2 = {
  input: number;
  cacheRead: number;
  /** Must be undefined when unknown; never silently coerced to 0. */
  cacheWrite?: number;
  cacheWriteBasis?: CacheWriteBasis;
  output: number;
};

/** Strictly mutually exclusive token counts. */
export type TokenCountsV2 = {
  input: number;
  cacheRead: number;
  cacheWrite: number;
  output: number;
};

export type UsageMixV2 = {
  inputPct: number;
  cacheReadPct: number;
  cacheWritePct: number;
  outputPct: number;
};

export const STANDARD_MIXES_V2: Readonly<Record<'coding_high_cache_no_write' | 'coding_high_cache_with_write' | 'chat_standard', UsageMixV2>> = Object.freeze({
  coding_high_cache_no_write: Object.freeze({ inputPct: 2.5, cacheReadPct: 97, cacheWritePct: 0, outputPct: 0.5 }),
  coding_high_cache_with_write: Object.freeze({ inputPct: 2.0, cacheReadPct: 95.5, cacheWritePct: 2.0, outputPct: 0.5 }),
  chat_standard: Object.freeze({ inputPct: 75, cacheReadPct: 0, cacheWritePct: 0, outputPct: 25 }),
});

export type BlendedPriceResultV2 =
  | { status: 'ok'; pricePerMTok: number }
  | { status: 'incomplete_missing_cache_write'; pricePerMTok: null };

export function validateMixV2(mix: UsageMixV2): void {
  for (const key of ['inputPct', 'cacheReadPct', 'cacheWritePct', 'outputPct'] as const) {
    nonnegative(mix[key], key);
  }
  const sum = mix.inputPct + mix.cacheReadPct + mix.cacheWritePct + mix.outputPct;
  if (Math.abs(sum - 100) > 1e-9) {
    throw new RangeError(`Mix percentages must sum to 100 (got ${sum})`);
  }
}

export function resolveCacheWritePrice(prices: ListPricesV2): number | null {
  nonnegative(prices.input, 'input');
  if (prices.cacheWrite !== undefined) {
    return nonnegative(prices.cacheWrite, 'cacheWrite');
  }
  if (prices.cacheWriteBasis === 'official_equals_input') {
    return prices.input;
  }
  return null;
}

export function blendedPricePerMTokV2(prices: ListPricesV2, mix: UsageMixV2): BlendedPriceResultV2 {
  nonnegative(prices.input, 'input');
  nonnegative(prices.cacheRead, 'cacheRead');
  nonnegative(prices.output, 'output');
  validateMixV2(mix);

  const cacheWritePrice = resolveCacheWritePrice(prices);
  if (mix.cacheWritePct > 0 && cacheWritePrice === null) {
    return { status: 'incomplete_missing_cache_write', pricePerMTok: null };
  }

  const pricePerMTok = (
    prices.input * mix.inputPct
    + prices.cacheRead * mix.cacheReadPct
    + (cacheWritePrice ?? 0) * mix.cacheWritePct
    + prices.output * mix.outputPct
  ) / 100;
  return { status: 'ok', pricePerMTok };
}

export function consumedValueUsdV2(tokens: TokenCountsV2, prices: ListPricesV2): { status: 'ok'; valueUsd: number } | { status: 'incomplete_missing_cache_write'; valueUsd: null } {
  for (const key of ['input', 'cacheRead', 'cacheWrite', 'output'] as const) {
    nonnegative(tokens[key], key);
  }
  nonnegative(prices.input, 'input');
  nonnegative(prices.cacheRead, 'cacheRead');
  nonnegative(prices.output, 'output');

  const cacheWritePrice = resolveCacheWritePrice(prices);
  if (tokens.cacheWrite > 0 && cacheWritePrice === null) {
    return { status: 'incomplete_missing_cache_write', valueUsd: null };
  }

  const valueUsd = (
    tokens.input * prices.input
    + tokens.cacheRead * prices.cacheRead
    + tokens.cacheWrite * (cacheWritePrice ?? 0)
    + tokens.output * prices.output
  ) / 1e6;
  return { status: 'ok', valueUsd };
}

export function observedMixFromTokens(tokens: TokenCountsV2): UsageMixV2 {
  for (const key of ['input', 'cacheRead', 'cacheWrite', 'output'] as const) {
    nonnegative(tokens[key], key);
  }
  const total = positive(tokens.input + tokens.cacheRead + tokens.cacheWrite + tokens.output, 'total tokens');
  return {
    inputPct: (tokens.input / total) * 100,
    cacheReadPct: (tokens.cacheRead / total) * 100,
    cacheWritePct: (tokens.cacheWrite / total) * 100,
    outputPct: (tokens.output / total) * 100,
  };
}

export function mixL1Distance(a: UsageMixV2, b: UsageMixV2): number {
  validateMixV2(a);
  validateMixV2(b);
  return (
    Math.abs(a.inputPct - b.inputPct)
    + Math.abs(a.cacheReadPct - b.cacheReadPct)
    + Math.abs(a.cacheWritePct - b.cacheWritePct)
    + Math.abs(a.outputPct - b.outputPct)
  );
}

export function isExactSameMix(a: UsageMixV2, b: UsageMixV2, tol = 1e-9): boolean {
  return mixL1Distance(a, b) <= tol;
}

/** v2 calendar-month projection (365.2425 / 12 / 7 = 4.348125 weeks/month). */
export function weeklyToCalendarMonth(value: number): number {
  return nonnegative(value, 'weekly value') * WEEKS_PER_CALENDAR_MONTH;
}

/** v2 symmetric window-to-weekly projection using WEEKS_PER_CALENDAR_MONTH. */
export function windowToWeeklyV2(value: number, windowKind: WindowKind, windowsPerWeek?: number): number {
  nonnegative(value, 'window value');
  switch (windowKind) {
    case 'weekly': return value;
    case 'monthly': return value / WEEKS_PER_CALENDAR_MONTH;
    case '5h':
    case 'daily':
      if (windowsPerWeek === undefined) throw new RangeError(`${windowKind} requires an explicit windowsPerWeek assumption`);
      return value * positive(windowsPerWeek, 'windowsPerWeek');
    default: throw new RangeError('Unknown window kind');
  }
}

/** Safe integer display bounds: floor low, ceil high (compatible with Number.isSafeInteger checks). */
export function displayBoundsFromFloat(range: Range): Range {
  nonnegative(range.low, 'low');
  nonnegative(range.high, 'high');
  if (range.low > range.high) throw new RangeError('low must be <= high');
  const low = Math.floor(range.low);
  const high = Math.ceil(range.high);
  if (!Number.isSafeInteger(low) || !Number.isSafeInteger(high)) {
    throw new RangeError('Display bounds exceed safe integer range');
  }
  return { low, high };
}

export type QuantizationMode = 'round' | 'floor' | 'ceil' | 'exact';
export type CapStatus = 'confirmed_capped' | 'confirmed_not_capped' | 'unknown_at_cap';
export type PrecisionGrade = 'coarse' | 'preliminary' | 'standard' | 'high_precision';

export type MeterReadingV2 = {
  before: number;
  after: number;
  step: number;
  quantization: QuantizationMode;
  beforeIsExactZero?: boolean;
  meterCapsAt100?: boolean;
};

export type CensoringInfo = {
  capStatus: CapStatus;
  ledgerComplete: boolean;
};

export type BatchMeasurementV2 = {
  batchId?: string;
  planSlug: string;
  servedModel: string;
  windowKind: WindowKind;
  scenarioId: string;
  meter: MeterReadingV2;
  censoring: CensoringInfo;
  tokensConsumed: TokenCountsV2;
  /** Official list prices snapshot at measurement time (for USD value & target-mix conversion). */
  officialPriceSnapshot: ListPricesV2;
};

export function meterInterval(value: number, step: number, quantization: QuantizationMode, exactZero = false): Range {
  nonnegative(value, 'meter reading');
  if (value > 100) throw new RangeError('meter reading must be <= 100');
  if (quantization !== 'exact') positive(step, 'meter step');
  else nonnegative(step, 'meter step');

  if (exactZero && value === 0) return { low: 0, high: 0 };

  switch (quantization) {
    case 'exact':
      return { low: value, high: value };
    case 'round':
      return { low: Math.max(0, value - step / 2), high: Math.min(100, value + step / 2) };
    case 'floor':
      return { low: value, high: Math.min(100, value + step) };
    case 'ceil':
      return { low: Math.max(0, value - step), high: value };
    default:
      throw new RangeError('Unknown quantization mode');
  }
}

export function classifyPrecisionGrade(displayedDeltaSteps: number): PrecisionGrade {
  if (displayedDeltaSteps < 5) return 'coarse';
  if (displayedDeltaSteps < 10) return 'preliminary';
  if (displayedDeltaSteps < 20) return 'standard';
  return 'high_precision';
}

export type BatchEvaluationV2 =
  | {
    status: 'invalid_batch';
    reason: string;
    observedMix: UsageMixV2;
    totalTokens: number;
  }
  | {
    status: 'censored_unbounded';
    reason: string;
    observedMix: UsageMixV2;
    totalTokens: number;
    consumedValueUsd: number | null;
  }
  | {
    status: 'upper_bound_only_capped';
    observedMix: UsageMixV2;
    totalTokens: number;
    consumedValueUsd: number | null;
    minDeltaPct: number;
    nativeWindowTokensUpper: number;
    windowValueUsdUpper: number | null;
  }
  | {
    status: 'lower_bound_only';
    observedMix: UsageMixV2;
    totalTokens: number;
    consumedValueUsd: number | null;
    maxDeltaPct: number;
    nativeWindowTokensLower: number;
    windowValueUsdLower: number | null;
  }
  | {
    status: 'finite';
    observedMix: UsageMixV2;
    totalTokens: number;
    consumedValueUsd: number | null;
    officialPriceSnapshot: Readonly<ListPricesV2>;
    displayedDeltaPct: number;
    displayedDeltaSteps: number;
    precisionGrade: PrecisionGrade;
    deltaPctRange: Range;
    nativeWindowTokens: Range;
    usdPerPct: Range | null;
    windowValueUsd: Range | null;
  };

export function measuredBatchV2(batch: BatchMeasurementV2): BatchEvaluationV2 {
  const { meter, censoring, tokensConsumed, officialPriceSnapshot } = batch;
  for (const key of ['input', 'cacheRead', 'cacheWrite', 'output'] as const) {
    nonnegative(tokensConsumed[key], key);
  }
  const totalTokens = tokensConsumed.input + tokensConsumed.cacheRead + tokensConsumed.cacheWrite + tokensConsumed.output;
  if (totalTokens <= 0) {
    throw new RangeError('totalTokens must be positive');
  }
  const observedMix = observedMixFromTokens(tokensConsumed);
  const valRes = consumedValueUsdV2(tokensConsumed, officialPriceSnapshot);
  const consumedValueUsd = valRes.status === 'ok' && valRes.valueUsd > 0 ? valRes.valueUsd : null;

  const beforeRange = meterInterval(meter.before, meter.step, meter.quantization, Boolean(meter.beforeIsExactZero));
  const afterRange = meterInterval(meter.after, meter.step, meter.quantization, false);

  const deltaMin = Math.max(0, afterRange.low - beforeRange.high);
  const deltaMax = afterRange.high - beforeRange.low;

  if (deltaMax <= 0) {
    return { status: 'invalid_batch', reason: 'non-positive max delta', observedMix, totalTokens };
  }

  // Confirmed hit cap: true consumption >= 100%, so true delta >= d = 100 - beforeRange.high.
  // Capacity 100*V/Δ <= 100*V/d has ONLY an upper bound (when ledgerComplete && d > 0).
  if (censoring.capStatus === 'confirmed_capped') {
    const d = 100 - beforeRange.high;
    if (!censoring.ledgerComplete || d <= 0) {
      return {
        status: 'censored_unbounded',
        reason: !censoring.ledgerComplete ? 'incomplete ledger at cap' : 'zero lower bound on capped delta (d <= 0)',
        observedMix,
        totalTokens,
        consumedValueUsd,
      };
    }
    return {
      status: 'upper_bound_only_capped',
      observedMix,
      totalTokens,
      consumedValueUsd,
      minDeltaPct: d,
      nativeWindowTokensUpper: (100 * totalTokens) / d,
      windowValueUsdUpper: consumedValueUsd !== null ? (100 * consumedValueUsd) / d : null,
    };
  }

  // Fail-closed: unknown_at_cap can NEVER produce a finite capacity interval,
  // even if the optional meterCapsAt100 flag was omitted in the ledger.
  if (
    censoring.capStatus === 'unknown_at_cap'
    || (meter.meterCapsAt100 && meter.after >= 100 && censoring.capStatus !== 'confirmed_not_capped')
  ) {
    return {
      status: 'censored_unbounded',
      reason: 'unknown_at_cap or capped meter at 100% without confirmed_not_capped',
      observedMix,
      totalTokens,
      consumedValueUsd,
    };
  }

  // Uncertainty spans zero: only a lower bound on capacity exists.
  if (deltaMin <= 0) {
    return {
      status: 'lower_bound_only',
      observedMix,
      totalTokens,
      consumedValueUsd,
      maxDeltaPct: deltaMax,
      nativeWindowTokensLower: (100 * totalTokens) / deltaMax,
      windowValueUsdLower: consumedValueUsd !== null ? (100 * consumedValueUsd) / deltaMax : null,
    };
  }

  const displayedDeltaPct = meter.after - meter.before;
  if (displayedDeltaPct <= 0) {
    return { status: 'invalid_batch', reason: 'non-positive displayed delta', observedMix, totalTokens };
  }
  const displayedDeltaSteps = meter.quantization === 'exact' ? Infinity : displayedDeltaPct / meter.step;
  const precisionGrade = classifyPrecisionGrade(displayedDeltaSteps);

  const nativeWindowTokens: Range = {
    low: (100 * totalTokens) / deltaMax,
    high: (100 * totalTokens) / deltaMin,
  };
  const usdPerPct: Range | null = consumedValueUsd !== null
    ? { low: consumedValueUsd / deltaMax, high: consumedValueUsd / deltaMin }
    : null;
  const windowValueUsd: Range | null = usdPerPct !== null
    ? { low: usdPerPct.low * 100, high: usdPerPct.high * 100 }
    : null;

  return {
    status: 'finite',
    observedMix,
    totalTokens,
    consumedValueUsd,
    officialPriceSnapshot: Object.freeze({ ...officialPriceSnapshot }),
    displayedDeltaPct,
    displayedDeltaSteps,
    precisionGrade,
    deltaPctRange: { low: deltaMin, high: deltaMax },
    nativeWindowTokens,
    usdPerPct,
    windowValueUsd,
  };
}

// =============================================================================
// Shadow-Weight Drift Detection (Order-Invariant Interval-Overlap Test)
// =============================================================================

export type DriftStatus =
  | 'insufficient_evidence'
  | 'compatible_with_proportional'
  | 'suspected_drift'
  | 'repeated_drift';

export type DriftAssessment = {
  status: DriftStatus;
  alertPriority: 'none' | 'normal' | 'high';
  pointRelativeSpread: number | null;
  qualifiedGroups: number;
  disjointPairs: number;
  repeatedSameDirection: boolean;
};

export type DriftBatchInput = {
  evaluation: BatchEvaluationV2;
  /** Distinct reset window or isolated session identifier for independence. */
  independentRunId: string;
};

function compareMixCanonical(a: UsageMixV2, b: UsageMixV2): number {
  const keys = ['inputPct', 'cacheReadPct', 'cacheWritePct', 'outputPct'] as const;
  for (const k of keys) {
    const diff = a[k] - b[k];
    if (Math.abs(diff) > 1e-12) return diff < 0 ? -1 : 1;
  }
  return 0;
}

function mixCanonicalKey(m: UsageMixV2): string {
  return `${m.inputPct.toFixed(6)}:${m.cacheReadPct.toFixed(6)}:${m.cacheWritePct.toFixed(6)}:${m.outputPct.toFixed(6)}`;
}

/**
 * Tests whether batches across distinct mixes (L1 >= 20pp) are compatible with
 * API-list-price proportional billing. Completely invariant to input array ordering.
 * Only non-censored batches with Δ/s >= 10 and complete USD valuation participate.
 */
export function detectShadowWeightDrift(inputs: DriftBatchInput[]): DriftAssessment {
  const qualified = inputs
    .filter((item): item is { evaluation: Extract<BatchEvaluationV2, { status: 'finite' }>; independentRunId: string } => {
      const e = item.evaluation;
      return e.status === 'finite' && e.displayedDeltaSteps >= 10 && e.usdPerPct !== null && e.consumedValueUsd !== null;
    })
    // Normalize order deterministically so all downstream logic is strictly permutation-invariant.
    .sort((a, b) => {
      const mCmp = compareMixCanonical(a.evaluation.observedMix, b.evaluation.observedMix);
      if (mCmp !== 0) return mCmp;
      if (a.independentRunId !== b.independentRunId) return a.independentRunId.localeCompare(b.independentRunId);
      const lCmp = a.evaluation.usdPerPct!.low - b.evaluation.usdPerPct!.low;
      if (Math.abs(lCmp) > 1e-12) return lCmp < 0 ? -1 : 1;
      const hCmp = a.evaluation.usdPerPct!.high - b.evaluation.usdPerPct!.high;
      return Math.abs(hCmp) > 1e-12 ? (hCmp < 0 ? -1 : 1) : 0;
    });

  if (qualified.length < 2) {
    return { status: 'insufficient_evidence', alertPriority: 'none', pointRelativeSpread: null, qualifiedGroups: qualified.length, disjointPairs: 0, repeatedSameDirection: false };
  }

  type DisjointEdge = {
    runLo: string;
    runHi: string;
    /** Canonical pair of observed mixes so repeated_drift requires re-testing the SAME mix pair. */
    mixPairKey: string;
    /** +1 if canonically-smaller mix has higher usd/pp; -1 if canonically-larger mix has higher usd/pp. */
    direction: -1 | 1;
  };

  let crossMixPairCount = 0;
  const disjointEdges: DisjointEdge[] = [];
  const participatingIndices = new Set<number>();

  for (let i = 0; i < qualified.length; i++) {
    for (let j = i + 1; j < qualified.length; j++) {
      const a = qualified[i];
      const b = qualified[j];
      if (mixL1Distance(a.evaluation.observedMix, b.evaluation.observedMix) < 20) continue;
      crossMixPairCount += 1;
      participatingIndices.add(i);
      participatingIndices.add(j);

      // Canonicalize pair orientation by mix order (not array index).
      const cmp = compareMixCanonical(a.evaluation.observedMix, b.evaluation.observedMix);
      const loItem = cmp <= 0 ? a : b;
      const hiItem = cmp <= 0 ? b : a;
      const loRange = loItem.evaluation.usdPerPct!;
      const hiRange = hiItem.evaluation.usdPerPct!;

      const mixPairKey = `${mixCanonicalKey(loItem.evaluation.observedMix)}||${mixCanonicalKey(hiItem.evaluation.observedMix)}`;

      if (loRange.low > hiRange.high) {
        disjointEdges.push({ runLo: loItem.independentRunId, runHi: hiItem.independentRunId, mixPairKey, direction: 1 });
      } else if (hiRange.low > loRange.high) {
        disjointEdges.push({ runLo: loItem.independentRunId, runHi: hiItem.independentRunId, mixPairKey, direction: -1 });
      }
    }
  }

  if (crossMixPairCount === 0) {
    return {
      status: 'insufficient_evidence',
      alertPriority: 'none',
      pointRelativeSpread: null,
      qualifiedGroups: 1,
      disjointPairs: 0,
      repeatedSameDirection: false,
    };
  }

  const pointEstimates = Array.from(participatingIndices).map(
    (idx) => qualified[idx].evaluation.consumedValueUsd! / qualified[idx].evaluation.displayedDeltaPct,
  );
  const sortedPoints = [...pointEstimates].sort((a, b) => a - b);
  const medianPoint = sortedPoints.length % 2 === 1
    ? sortedPoints[(sortedPoints.length - 1) / 2]
    : (sortedPoints[sortedPoints.length / 2 - 1] + sortedPoints[sortedPoints.length / 2]) / 2;
  const pointRelativeSpread = medianPoint > 0
    ? (sortedPoints[sortedPoints.length - 1] - sortedPoints[0]) / medianPoint
    : null;
  const highPriority = pointRelativeSpread !== null && pointRelativeSpread > 0.25;

  if (disjointEdges.length === 0) {
    return {
      status: 'compatible_with_proportional',
      alertPriority: highPriority ? 'high' : 'none',
      pointRelativeSpread,
      qualifiedGroups: participatingIndices.size,
      disjointPairs: 0,
      repeatedSameDirection: false,
    };
  }

  // Exact permutation-invariant check for >= 2 vertex-disjoint same-direction edges
  // on the SAME canonical mix pair (4 distinct independentRunIds across a repeated retest of the same pair).
  let repeatedSameDirection = false;
  for (let i = 0; i < disjointEdges.length && !repeatedSameDirection; i++) {
    for (let j = i + 1; j < disjointEdges.length; j++) {
      const e1 = disjointEdges[i];
      const e2 = disjointEdges[j];
      if (e1.direction !== e2.direction || e1.mixPairKey !== e2.mixPairKey) continue;
      const runs = new Set([e1.runLo, e1.runHi, e2.runLo, e2.runHi]);
      if (runs.size === 4) {
        repeatedSameDirection = true;
        break;
      }
    }
  }

  return {
    status: repeatedSameDirection ? 'repeated_drift' : 'suspected_drift',
    alertPriority: highPriority ? 'high' : 'normal',
    pointRelativeSpread,
    qualifiedGroups: participatingIndices.size,
    disjointPairs: disjointEdges.length,
    repeatedSameDirection,
  };
}

// =============================================================================
// Target-Mix Token Capacity Projection (Exact Native vs Official-Snapshot Extrap)
// =============================================================================

export type TargetMixCapacityResult =
  | {
    status: 'native_exact_mix';
    eligibleForDeterministicRecommendation: boolean;
    windowTokens: Range;
    assumptions: [];
  }
  | {
    status: 'extrapolated_from_official_snapshot';
    eligibleForDeterministicRecommendation: boolean;
    windowTokens: Range;
    targetOfficialBlendedPrice: number;
    assumptions: ['api_list_weight_proportionality'];
  }
  | {
    status: 'blocked';
    reason: 'drift_forbids_extrapolation' | 'incomplete_official_snapshot_price' | 'zero_target_blended_price' | 'non_finite_batch';
    windowTokens: null;
  };

function priceSnapshotsEqual(a: ListPricesV2, b: ListPricesV2): boolean {
  return (
    a.input === b.input
    && a.cacheRead === b.cacheRead
    && a.output === b.output
    && a.cacheWrite === b.cacheWrite
    && a.cacheWriteBasis === b.cacheWriteBasis
  );
}

/**
 * Converts a finite batch evaluation to target-mix window token capacity.
 * - Strictly identical mix (L1 <= 1e-9): directly reuses native token range (even if cacheWrite price is missing).
 * - Any other mix: always uses the officialPriceSnapshot bound onto `evaluation` so V and Q
 *   are guaranteed to come from the exact same snapshot. If an optional `officialPriceSnapshot`
 *   is supplied by the caller, it is verified to match `evaluation.officialPriceSnapshot`.
 */
export function projectBatchToTargetMix(params: {
  evaluation: BatchEvaluationV2;
  officialPriceSnapshot?: ListPricesV2;
  targetMix: UsageMixV2;
  driftStatus: DriftStatus;
}): TargetMixCapacityResult {
  const { evaluation, officialPriceSnapshot, targetMix, driftStatus } = params;
  validateMixV2(targetMix);

  if (evaluation.status !== 'finite') {
    return { status: 'blocked', reason: 'non_finite_batch', windowTokens: null };
  }

  if (officialPriceSnapshot !== undefined && !priceSnapshotsEqual(evaluation.officialPriceSnapshot, officialPriceSnapshot)) {
    throw new RangeError('officialPriceSnapshot must match the snapshot bound to evaluation');
  }
  const boundSnapshot = evaluation.officialPriceSnapshot;

  if (isExactSameMix(evaluation.observedMix, targetMix)) {
    return {
      status: 'native_exact_mix',
      eligibleForDeterministicRecommendation: evaluation.precisionGrade !== 'coarse',
      windowTokens: evaluation.nativeWindowTokens,
      assumptions: [],
    };
  }

  if (driftStatus === 'suspected_drift' || driftStatus === 'repeated_drift') {
    return { status: 'blocked', reason: 'drift_forbids_extrapolation', windowTokens: null };
  }

  if (evaluation.windowValueUsd === null) {
    return { status: 'blocked', reason: 'incomplete_official_snapshot_price', windowTokens: null };
  }

  const qRes = blendedPricePerMTokV2(boundSnapshot, targetMix);
  if (qRes.status !== 'ok') {
    return { status: 'blocked', reason: 'incomplete_official_snapshot_price', windowTokens: null };
  }
  if (qRes.pricePerMTok <= 0) {
    return { status: 'blocked', reason: 'zero_target_blended_price', windowTokens: null };
  }

  const windowTokens: Range = {
    low: (evaluation.windowValueUsd.low / qRes.pricePerMTok) * 1e6,
    high: (evaluation.windowValueUsd.high / qRes.pricePerMTok) * 1e6,
  };

  return {
    status: 'extrapolated_from_official_snapshot',
    // When drift evidence is insufficient, extrapolation is reference-only and excluded from deterministic recommendation.
    eligibleForDeterministicRecommendation: driftStatus === 'compatible_with_proportional' && evaluation.precisionGrade !== 'coarse',
    windowTokens,
    targetOfficialBlendedPrice: qRes.pricePerMTok,
    assumptions: ['api_list_weight_proportionality'],
  };
}

// =============================================================================
// Multi-Batch Aggregator (Conservative Envelope + Weighted Median + IQR)
// =============================================================================

export type AggregatedWindowResult = {
  status: 'ok' | 'coarse_only' | 'no_finite_batches';
  batchCount: number;
  envelopeTokens: Range | null;
  weightedMedianTokens: number | null;
  iqrOverMedian: number | null;
  precisionGrade: PrecisionGrade | null;
  intraScenarioVarianceWarning: boolean;
  excludedCounts: {
    invalid: number;
    censoredUnbounded: number;
    upperBoundOnlyCapped: number;
    lowerBoundOnly: number;
    coarseExcludedFromEnvelope: number;
  };
  oneSidedBounds: {
    lowerBounds: number[];
    upperBoundsCapped: number[];
  };
};

function weightedMedian(items: { value: number; weight: number }[]): number {
  const sorted = [...items].sort((a, b) => a.value - b.value);
  const totalWeight = sorted.reduce((acc, item) => acc + item.weight, 0);
  let cumulative = 0;
  for (const item of sorted) {
    cumulative += item.weight;
    if (cumulative >= totalWeight / 2) return item.value;
  }
  return sorted[sorted.length - 1].value;
}

function quantile(sorted: number[], p: number): number {
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function aggregateBatchesV2(evaluations: BatchEvaluationV2[]): AggregatedWindowResult {
  const excludedCounts = {
    invalid: 0,
    censoredUnbounded: 0,
    upperBoundOnlyCapped: 0,
    lowerBoundOnly: 0,
    coarseExcludedFromEnvelope: 0,
  };
  const oneSidedBounds = { lowerBounds: [] as number[], upperBoundsCapped: [] as number[] };
  const finite: Extract<BatchEvaluationV2, { status: 'finite' }>[] = [];

  for (const ev of evaluations) {
    switch (ev.status) {
      case 'invalid_batch': excludedCounts.invalid += 1; break;
      case 'censored_unbounded': excludedCounts.censoredUnbounded += 1; break;
      case 'upper_bound_only_capped':
        excludedCounts.upperBoundOnlyCapped += 1;
        oneSidedBounds.upperBoundsCapped.push(ev.nativeWindowTokensUpper);
        break;
      case 'lower_bound_only':
        excludedCounts.lowerBoundOnly += 1;
        oneSidedBounds.lowerBounds.push(ev.nativeWindowTokensLower);
        break;
      case 'finite':
        finite.push(ev);
        break;
    }
  }

  if (finite.length === 0) {
    return {
      status: 'no_finite_batches',
      batchCount: 0,
      envelopeTokens: null,
      weightedMedianTokens: null,
      iqrOverMedian: null,
      precisionGrade: null,
      intraScenarioVarianceWarning: false,
      excludedCounts,
      oneSidedBounds,
    };
  }

  const nonCoarse = finite.filter((e) => e.precisionGrade !== 'coarse');
  const pool = nonCoarse.length > 0 ? nonCoarse : finite;
  if (nonCoarse.length > 0) {
    excludedCounts.coarseExcludedFromEnvelope = finite.length - nonCoarse.length;
  }

  const envelopeTokens: Range = {
    low: Math.min(...pool.map((e) => e.nativeWindowTokens.low)),
    high: Math.max(...pool.map((e) => e.nativeWindowTokens.high)),
  };

  const midpoints = pool.map((e) => ({
    value: (100 * e.totalTokens) / e.displayedDeltaPct,
    weight: e.displayedDeltaPct,
  }));
  const medianVal = weightedMedian(midpoints);

  let iqrOverMedian: number | null = null;
  if (pool.length >= 3 && medianVal > 0) {
    const sortedVals = midpoints.map((m) => m.value).sort((a, b) => a - b);
    const iqr = quantile(sortedVals, 0.75) - quantile(sortedVals, 0.25);
    iqrOverMedian = iqr / medianVal;
  }

  // Flag intra-scenario variance if two standard/high-precision batches have disjoint intervals.
  const highPrec = pool.filter((e) => e.displayedDeltaSteps >= 10);
  let intraScenarioVarianceWarning = false;
  for (let i = 0; i < highPrec.length && !intraScenarioVarianceWarning; i++) {
    for (let j = i + 1; j < highPrec.length; j++) {
      if (
        highPrec[i].nativeWindowTokens.low > highPrec[j].nativeWindowTokens.high
        || highPrec[j].nativeWindowTokens.low > highPrec[i].nativeWindowTokens.high
      ) {
        intraScenarioVarianceWarning = true;
        break;
      }
    }
  }

  const gradeRank: Record<PrecisionGrade, number> = { coarse: 0, preliminary: 1, standard: 2, high_precision: 3 };
  const bestGrade = pool.reduce<PrecisionGrade>((best, e) => (gradeRank[e.precisionGrade] > gradeRank[best] ? e.precisionGrade : best), 'coarse');

  return {
    status: nonCoarse.length > 0 ? 'ok' : 'coarse_only',
    batchCount: pool.length,
    envelopeTokens,
    weightedMedianTokens: medianVal,
    iqrOverMedian,
    precisionGrade: bestGrade,
    intraScenarioVarianceWarning,
    excludedCounts,
    oneSidedBounds,
  };
}

// =============================================================================
// Multi-Window Binding Constraint & Usage Schedule (Coverage-Aware)
// =============================================================================

export type UsageSchedule = {
  id: 'ceiling' | 'heavy_dev' | 'workday' | 'custom';
  /** Equivalent full-load 5h windows per active day; physically <= 4.8. */
  active5hWindowsPerActiveDay: number;
  /** Active days per week; physically <= 7. */
  activeDaysPerWeek: number;
};

export const STANDARD_SCHEDULES: Readonly<Record<'workday' | 'heavy_dev' | 'ceiling', UsageSchedule>> = Object.freeze({
  workday: Object.freeze({ id: 'workday', active5hWindowsPerActiveDay: 1.5, activeDaysPerWeek: 5 }),
  heavy_dev: Object.freeze({ id: 'heavy_dev', active5hWindowsPerActiveDay: 2.0, activeDaysPerWeek: 6 }),
  ceiling: Object.freeze({ id: 'ceiling', active5hWindowsPerActiveDay: MAX_5H_WINDOWS_PER_DAY, activeDaysPerWeek: MAX_DAYS_PER_WEEK }),
});

export function validateUsageSchedule(schedule: UsageSchedule): void {
  positive(schedule.active5hWindowsPerActiveDay, 'active5hWindowsPerActiveDay');
  positive(schedule.activeDaysPerWeek, 'activeDaysPerWeek');
  if (schedule.active5hWindowsPerActiveDay > MAX_5H_WINDOWS_PER_DAY + 1e-12) {
    throw new RangeError(`active5hWindowsPerActiveDay cannot exceed ${MAX_5H_WINDOWS_PER_DAY}`);
  }
  if (schedule.activeDaysPerWeek > MAX_DAYS_PER_WEEK + 1e-12) {
    throw new RangeError(`activeDaysPerWeek cannot exceed ${MAX_DAYS_PER_WEEK}`);
  }
}

export type MonthlyBasis = 'native_monthly' | 'projected_from_weekly' | 'schedule_bounded';
export type WindowCoverage = 'complete' | 'partial' | 'unknown';
export type BindingWindowCandidate = WindowKind | 'unmeasured_window';

export type WindowCapacityInput = {
  windowKind: WindowKind;
  tokensRange: Range;
};

export type EffectiveMonthlyCapResult = {
  coverage: WindowCoverage;
  /**
   * When coverage === 'complete': both low and high are finite.
   * When coverage === 'partial': low is null (unmeasured window may bind lower), high is finite upper bound.
   * When coverage === 'unknown': both are null.
   */
  effectiveTokens: { low: number | null; high: number | null };
  possibleBindingWindows: BindingWindowCandidate[];
  monthlyBasis: MonthlyBasis | null;
  projectedByWindow: Partial<Record<WindowKind, Range>>;
};

export function projectWindowToMonthlyTokens(windowKind: WindowKind, range: Range, schedule: UsageSchedule): Range {
  validateUsageSchedule(schedule);
  nonnegative(range.low, 'range.low');
  nonnegative(range.high, 'range.high');
  if (range.low > range.high) throw new RangeError('range.low must be <= range.high');

  switch (windowKind) {
    case 'monthly':
      return { low: range.low, high: range.high };
    case 'weekly':
      return { low: weeklyToCalendarMonth(range.low), high: weeklyToCalendarMonth(range.high) };
    case 'daily': {
      const factor = schedule.activeDaysPerWeek * WEEKS_PER_CALENDAR_MONTH;
      return { low: range.low * factor, high: range.high * factor };
    }
    case '5h': {
      const factor = schedule.active5hWindowsPerActiveDay * schedule.activeDaysPerWeek * WEEKS_PER_CALENDAR_MONTH;
      return { low: range.low * factor, high: range.high * factor };
    }
    default:
      throw new RangeError('Unknown window kind');
  }
}

/**
 * Computes effective monthly token cap across all measured windows for ONE target mix.
 * Requires the list of known active windows for the plan (from data/quota/plan-windows.json)
 * to distinguish complete vs partial coverage.
 */
export function effectiveMonthlyCapV2(params: {
  measuredWindows: WindowCapacityInput[];
  knownActiveWindows: WindowKind[];
  schedule: UsageSchedule;
}): EffectiveMonthlyCapResult {
  const { measuredWindows, knownActiveWindows, schedule } = params;
  validateUsageSchedule(schedule);

  if (measuredWindows.length === 0) {
    return {
      coverage: 'unknown',
      effectiveTokens: { low: null, high: null },
      possibleBindingWindows: knownActiveWindows.length > 0 ? ['unmeasured_window'] : [],
      monthlyBasis: null,
      projectedByWindow: {},
    };
  }

  const projectedByWindow: Partial<Record<WindowKind, Range>> = {};
  const measuredSet = new Set<WindowKind>();
  for (const item of measuredWindows) {
    if (measuredSet.has(item.windowKind)) {
      throw new RangeError(`Duplicate windowKind: ${item.windowKind}`);
    }
    measuredSet.add(item.windowKind);
    projectedByWindow[item.windowKind] = projectWindowToMonthlyTokens(item.windowKind, item.tokensRange, schedule);
  }

  const missingKnown = knownActiveWindows.filter((w) => !measuredSet.has(w));
  const coverage: WindowCoverage = knownActiveWindows.length > 0 && missingKnown.length === 0 ? 'complete' : 'partial';

  const entries = Object.entries(projectedByWindow) as [WindowKind, Range][];
  const minLow = Math.min(...entries.map(([, r]) => r.low));
  const minHigh = Math.min(...entries.map(([, r]) => r.high));

  const possibleBindingWindows: BindingWindowCandidate[] = entries
    .filter(([, r]) => r.low <= minHigh)
    .map(([w]) => w);

  if (coverage === 'partial') {
    possibleBindingWindows.push('unmeasured_window');
  }

  let monthlyBasis: MonthlyBasis;
  if (possibleBindingWindows.includes('5h') || possibleBindingWindows.includes('daily')) {
    monthlyBasis = 'schedule_bounded';
  } else if (possibleBindingWindows.length === 1 && possibleBindingWindows[0] === 'monthly') {
    monthlyBasis = 'native_monthly';
  } else {
    monthlyBasis = 'projected_from_weekly';
  }

  return {
    coverage,
    effectiveTokens: {
      low: coverage === 'complete' ? minLow : null,
      high: minHigh,
    },
    possibleBindingWindows,
    monthlyBasis,
    projectedByWindow,
  };
}
