# Quota Calculation Methodology v2

This document specifies the mathematical rules implemented in `src/lib/quota/engine.ts` (v2 API) and the Git-versioned raw measurement ledger in `data/quota/`.

Core principle: **when evidence is insufficient, return an explicit unquantified or one-sided state rather than fabricating precision.**

## 1. Calendar-Month Time Basis

- `WEEKS_PER_CALENDAR_MONTH = 365.2425 / 12 / 7 = 4.348125` (displayed as `≈4.35`).
- Both weekly-to-monthly (`weeklyToCalendarMonth`) and monthly-to-weekly (`windowToWeeklyV2`) share this constant.
- Every monthly figure carries an explicit `monthlyBasis`:
  - `native_monthly`: measured directly on a native monthly window.
  - `projected_from_weekly`: weekly window multiplied by `4.348125`.
  - `schedule_bounded`: constrained by `5h` or `daily` windows under an explicit `UsageSchedule`.
- Legacy `quota_estimates` rows without raw ledgers stay on v1 4-week semantics (`weeklyToMonthly`) and are not retroactively recalculated. Intermediate math retains floating-point precision; integer display bounds use `Math.floor(low)` and `Math.ceil(high)` (`displayBoundsFromFloat`).

## 2. Four-Category Token & Price Model

Token counts are strictly mutually exclusive: `{ input, cacheRead, cacheWrite, output }`.

- Standard named presets (`STANDARD_MIXES_V2`):
  - `coding_high_cache_no_write`: `{ inputPct: 2.5, cacheReadPct: 97, cacheWritePct: 0, outputPct: 0.5 }`
  - `coding_high_cache_with_write`: `{ inputPct: 2.0, cacheReadPct: 95.5, cacheWritePct: 2.0, outputPct: 0.5 }`
  - `chat_standard`: `{ inputPct: 75, cacheReadPct: 0, cacheWritePct: 0, outputPct: 25 }`
- Missing `cacheWrite` prices are never silently coerced to `$0`:
  - When `cacheWritePct === 0`, `cacheWrite` price is not required.
  - When `cacheWritePct > 0`, channels without a verified `cacheWrite` price (or explicit `official_equals_input` basis) return `incomplete_missing_cache_write` and are excluded from lowest-price rankings.

## 3. Meter Quantization, Censoring, and Precision Gates

Each meter reading `r ∈ [0, 100]` with display step `s` maps to a true interval `[r_min, r_max]` by `quantization`:
- `round`: `[max(0, r - s/2), min(100, r + s/2)]`
- `floor`: `[r, min(100, r + s)]` (with `beforeIsExactZero: true` collapsing `r = 0` to `[0, 0]`)
- `ceil`: `[max(0, r - s), r]`
- `exact`: `[r, r]`

Censoring rules (`censoring.capStatus` and `censoring.ledgerComplete`):
- `confirmed_capped`: true consumption is at least 100%, so true delta has lower bound `d = 100 - r_before_max`. Capacity `100V / Δ <= 100V / d` has **only an upper bound** (`upper_bound_only_capped`), emitted only when `ledgerComplete === true && d > 0`. Otherwise `censored_unbounded`.
- `meterCapsAt100 && after >= 100 && capStatus === 'unknown_at_cap'`: cannot rule out overflow beyond 100%; returns `censored_unbounded` (never emits a finite capacity lower bound).
- `deltaMax <= 0`: `invalid_batch`.
- `deltaMin <= 0 < deltaMax`: `lower_bound_only` (no upper bound).
- `deltaMin > 0`: `finite`, graded by displayed step ratio `Δ_disp / s`:
  - `< 5`: `coarse`
  - `5 .. <10`: `preliminary`
  - `10 .. <20`: `standard`
  - `>= 20`: `high_precision`

## 4. Native Capacity vs. Target-Mix Extrapolation & Drift Test

- **Native observed-mix capacity**: `C_native = [100N / Δ_max, 100N / Δ_min]` where `N` is total mutually exclusive tokens. Valid even when `cacheWrite` price is missing. Reused directly **only** when the target mix is strictly identical (`L1 <= 1e-9`) under matching conditions.
- **Cross-mix extrapolation**: uses the **same official price snapshot** to compute consumed value `V` and target blended price `Q`, yielding `[100V / Δ_max * 1e6 / Q, 100V / Δ_min * 1e6 / Q]`. Third-party channel discounts `P` never substitute for `Q`.
- **Shadow-weight drift (`detectShadowWeightDrift`)**:
  - Only non-censored batches with `Δ_disp / s >= 10` and complete USD valuation across distinct mixes (`L1 >= 20pp`) participate.
  - `insufficient_evidence`: fewer than 2 distinct mix groups (extrapolation is reference-only and excluded from deterministic recommendations).
  - `compatible_with_proportional`: all cross-mix `usdPerPct` intervals overlap (extrapolation permitted with assumption label; point spread > 25% triggers high-priority ops alert only).
  - `suspected_drift`: first disjoint cross-mix interval pair (extrapolation blocked).
  - `repeated_drift`: at least 2 independent disjoint pairs in the same direction (extrapolation permanently blocked; report per scenario).

## 5. Multi-Batch Aggregation & Multi-Window Binding Constraints

- `aggregateBatchesV2` excludes invalid, censored, and one-sided batches (keeping one-sided bounds as separate evidence). When at least one non-`coarse` batch exists, the conservative envelope is computed only over non-`coarse` batches; if all finite batches are `coarse`, it returns `coarse_only`.
- `effectiveMonthlyCapV2` intersects all measured windows for a single target mix under a physically validated `UsageSchedule` (`0 < active5hWindowsPerActiveDay <= 4.8`, `0 < activeDaysPerWeek <= 7`) against `data/quota/plan-windows.json`:
  - `complete`: all known active windows are measured; returns `[min_w L_w, min_w H_w]` and `possibleBindingWindows = { w | L_w <= min_w H_w }`.
  - `partial`: unmeasured active windows exist; overall lower bound is `null` (only upper bound `min_w H_w` is guaranteed) and `unmeasured_window` is added to `possibleBindingWindows`.
  - `unknown`: no finite window measurements; excluded from capacity rankings.
- Models sharing a `poolId` in `data/quota/shared-pools.json` are never additive.
