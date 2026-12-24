'use client';

import { useMemo, useState } from 'react';
import {
  evaluateByBudget,
  evaluateByTargetUsage,
  type PaygChannelInput,
  type PlanCapacityInput,
} from '@/lib/quota/calculator';
import {
  effectiveMonthlyCapV2,
  STANDARD_MIXES_V2,
  STANDARD_SCHEDULES,
  type UsageSchedule,
  type WindowKind,
} from '@/lib/quota/engine';
import type { CalculatorSeedPlan } from '@/lib/quota/quota-bench-adapter';

export type QuotaBudgetCalculatorProps = {
  locale: string;
  seedPlans: CalculatorSeedPlan[];
};

type Mode = 'usage' | 'budget';
type SchedulePresetId = 'workday' | 'heavy_dev' | 'ceiling';

type PerPlanRateInputs = {
  /** Official blended list price Q (USD/MTok) used ONLY to convert measured USD windows to plan token cap C. */
  officialQ: string;
  /** Purchase/overage API channel blended price P (USD/MTok) used ONLY for PAYG cost, overage & breakeven. */
  paygP: string;
};

function fmtUsd(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  if (value < 0.01 && value > 0) return `$${value.toFixed(4)}`;
  return `$${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

function fmtTokensM(value: number | null, zh: boolean): string {
  if (value === null || !Number.isFinite(value)) return zh ? '未知' : 'Unknown';
  const m = value / 1e6;
  if (m >= 1000) return `${(m / 1000).toFixed(2)}B`;
  if (m >= 1) return `${m.toFixed(1)}M`;
  return `${(value / 1e3).toFixed(0)}K`;
}

function parsePositiveRate(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) && num > 0 ? num : null;
}

/**
 * Builds PlanCapacityInput from a seed plan and optional manual official list price Q.
 * - Any manual user-supplied Q ALWAYS marks `projectionBasis: 'manual_q_conditional'` so
 *   unverified cross-mix extrapolation can NEVER unlock deterministic / guaranteed claims.
 * - When manual Q is omitted and v2 native observed-mix token ranges are present, uses
 *   native token capacity directly (`projectionBasis: 'native_exact_mix'`).
 */
export function buildPlanCapacityInputFromSeed(
  selectedPlan: CalculatorSeedPlan,
  officialQ: number | null,
  schedule: UsageSchedule,
): PlanCapacityInput {
  const useManualQ = officialQ !== null;
  const measuredWindows = useManualQ
    ? (Object.entries(selectedPlan.measuredWindowUsd) as [WindowKind, { low: number; high: number }][])
      .map(([windowKind, usd]) => ({
        windowKind,
        tokensRange: {
          low: (usd.low / officialQ) * 1e6,
          high: (usd.high / officialQ) * 1e6,
        },
      }))
    : selectedPlan.measuredWindowNativeTokens
      ? (Object.entries(selectedPlan.measuredWindowNativeTokens) as [WindowKind, { low: number; high: number }][])
        .map(([windowKind, tok]) => ({
          windowKind,
          tokensRange: { low: tok.low, high: tok.high },
        }))
      : [];

  const effectiveCap = effectiveMonthlyCapV2({
    measuredWindows,
    knownActiveWindows: selectedPlan.knownActiveWindows,
    schedule,
  });

  return {
    planSlug: selectedPlan.planSlug,
    planName: selectedPlan.planName,
    providerName: selectedPlan.providerName,
    servedModel: selectedPlan.servedModel,
    scenarioId: selectedPlan.scenarioId,
    monthlyFeeUsd: selectedPlan.monthlyFeeUsd,
    allowOverageApi: selectedPlan.allowOverageApi,
    sharedPoolId: selectedPlan.sharedPoolId,
    evidenceQuality: selectedPlan.evidenceQuality,
    projectionBasis: useManualQ ? 'manual_q_conditional' : 'native_exact_mix',
    hasRoughWindow: selectedPlan.hasRoughWindow,
    effectiveCap,
  };
}

export function QuotaBudgetCalculator({
  locale,
  seedPlans,
}: QuotaBudgetCalculatorProps) {
  const zh = locale === 'zh';
  const [selectedPlanSlug, setSelectedPlanSlug] = useState<string>(seedPlans[0]?.planSlug ?? '');
  const [mode, setMode] = useState<Mode>('usage');
  const [schedulePreset, setSchedulePreset] = useState<SchedulePresetId>('workday');
  const [targetTokensM, setTargetTokensM] = useState<number>(50);
  const [monthlyBudgetUsd, setMonthlyBudgetUsd] = useState<number>(100);
  const [spendRemainderOnApi, setSpendRemainderOnApi] = useState<boolean>(true);
  /**
   * Isolated per-(plan, model, scenario) rate inputs so switching plans NEVER carries
   * one model's price onto another, and official snapshot price Q stays strictly separate
   * from purchase channel price P.
   */
  const [ratesByPlan, setRatesByPlan] = useState<Record<string, PerPlanRateInputs>>({});

  const selectedPlan = seedPlans.find((p) => p.planSlug === selectedPlanSlug) ?? seedPlans[0] ?? null;
  const schedule: UsageSchedule = STANDARD_SCHEDULES[schedulePreset];

  const currentRates: PerPlanRateInputs = selectedPlan
    ? (ratesByPlan[selectedPlan.planSlug] ?? { officialQ: '', paygP: '' })
    : { officialQ: '', paygP: '' };

  function updateCurrentRate(field: keyof PerPlanRateInputs, value: string) {
    if (!selectedPlan) return;
    setRatesByPlan((prev) => ({
      ...prev,
      [selectedPlan.planSlug]: {
        ...(prev[selectedPlan.planSlug] ?? { officialQ: '', paygP: '' }),
        [field]: value,
      },
    }));
  }

  const officialQ = useMemo(() => parsePositiveRate(currentRates.officialQ), [currentRates.officialQ]);
  const paygP = useMemo(() => parsePositiveRate(currentRates.paygP), [currentRates.paygP]);

  const computed = useMemo(() => {
    if (!selectedPlan) return null;

    const planInput = buildPlanCapacityInputFromSeed(selectedPlan, officialQ, schedule);

    // PAYG baseline & overage depend ONLY on paygP.
    const channels: PaygChannelInput[] = paygP !== null
      ? [{
        providerSlug: 'user-supplied-payg-rate',
        providerName: zh ? '用户输入购买渠道单价 P' : 'User-supplied PAYG channel rate P',
        modelSlug: selectedPlan.servedModel,
        prices: {
          input: paygP,
          cacheRead: paygP,
          cacheWrite: paygP,
          cacheWriteBasis: 'official_equals_input',
          output: paygP,
        },
        verifiedAt: 'user-input',
        sourceUrl: 'user-input',
      }]
      : [];

    const mix = STANDARD_MIXES_V2.coding_high_cache_no_write;
    const usageReport = evaluateByTargetUsage({
      targetMonthlyTokens: Math.max(0, targetTokensM) * 1e6,
      plans: [planInput],
      channels,
      mix,
    });
    const budgetReport = evaluateByBudget({
      monthlyBudgetUsd: Math.max(0, monthlyBudgetUsd),
      spendRemainderOnApi,
      plans: [planInput],
      channels,
      mix,
    });

    return { planInput, usageReport, budgetReport };
  }, [monthlyBudgetUsd, officialQ, paygP, schedule, selectedPlan, spendRemainderOnApi, targetTokensM, zh]);

  if (!selectedPlan || !computed) return null;
  const { planInput, usageReport, budgetReport } = computed;
  const evaluation = usageReport.recommendedPlans[0] ?? usageReport.unverifiedOrExcludedPlans[0];

  return (
    <section
      id="calculator"
      className="mt-8 scroll-mt-20 rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-950"
      data-testid="quota-budget-calculator"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            {zh ? '订阅 vs API 预算与盈亏平衡试算器（v2 严格口径）' : 'Subscription vs. API Budget & Breakeven Calculator (v2)'}
          </h2>
          <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
            {zh
              ? '按「套餐 + 模型 + 实测场景」独立隔离保存价格，官方折算价 Q（决定订阅容量 C）与渠道购买价 P（决定 PAYG 支出与补量）严格分离；改变 P 绝不改变订阅容量。'
              : 'Rates are isolated per (plan, model, scenario). Official list rate Q (for plan token cap C) is strictly separated from purchase channel rate P (for PAYG cost, overage & breakeven); changing P never alters plan capacity.'}
          </p>
        </div>
        <div className="flex rounded-lg border border-zinc-200 p-0.5 text-xs dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setMode('usage')}
            className={`rounded-md px-3 py-1.5 font-medium transition-colors ${mode === 'usage' ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950' : 'text-zinc-600 dark:text-zinc-400'}`}
          >
            {zh ? '按目标月用量' : 'By target usage'}
          </button>
          <button
            type="button"
            onClick={() => setMode('budget')}
            className={`rounded-md px-3 py-1.5 font-medium transition-colors ${mode === 'budget' ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950' : 'text-zinc-600 dark:text-zinc-400'}`}
          >
            {zh ? '按月预算' : 'By budget'}
          </button>
        </div>
      </div>

      <div className="mt-4 grid gap-4 rounded-xl border border-zinc-100 bg-zinc-50/70 p-4 sm:grid-cols-2 lg:grid-cols-5 dark:border-zinc-800/80 dark:bg-zinc-900/40">
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            {zh ? '选择实测套餐 · 模型 · 场景' : 'Plan · Model · Scenario'}
          </label>
          <select
            value={selectedPlan.planSlug}
            onChange={(e) => setSelectedPlanSlug(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
          >
            {seedPlans.map((p) => (
              <option key={p.planSlug} value={p.planSlug}>
                {p.verifiedCondition
                  ? `${p.planName} · ${p.servedModel} (${p.scenarioId} · ${p.verifiedCondition.label})`
                  : `${p.planName} · ${p.servedModel} (${p.scenarioId})`}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            {zh ? '官方标价折算单价 Q ($/MTok)' : 'Official list rate Q ($/MTok)'}
          </label>
          <input
            type="number"
            min={0}
            step={0.1}
            value={currentRates.officialQ}
            onChange={(e) => updateCurrentRate('officialQ', e.target.value)}
            placeholder={zh ? '仅用于折算订阅容量 C' : 'Plan token cap C only'}
            className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            {zh ? '购买/补量渠道单价 P ($/MTok)' : 'Purchase/overage rate P ($/MTok)'}
          </label>
          <input
            type="number"
            min={0}
            step={0.1}
            value={currentRates.paygP}
            onChange={(e) => updateCurrentRate('paygP', e.target.value)}
            placeholder={zh ? '仅用于 PAYG 与补量比较' : 'PAYG & overage only'}
            className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            {mode === 'usage'
              ? (zh ? '目标月用量（MTok）' : 'Target monthly usage (MTok)')
              : (zh ? '目标月预算（USD）' : 'Monthly budget (USD)')}
          </label>
          {mode === 'usage' ? (
            <input
              type="number"
              min={0}
              step={10}
              value={targetTokensM}
              onChange={(e) => setTargetTokensM(Number(e.target.value) || 0)}
              className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
            />
          ) : (
            <div className="mt-1.5 space-y-1.5">
              <input
                type="number"
                min={0}
                step={10}
                value={monthlyBudgetUsd}
                onChange={(e) => setMonthlyBudgetUsd(Number(e.target.value) || 0)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
              />
              <label className="flex items-center gap-1.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                <input
                  type="checkbox"
                  checked={spendRemainderOnApi}
                  onChange={(e) => setSpendRemainderOnApi(e.target.checked)}
                />
                {zh ? '余钱买 API' : 'Spend remainder on API'}
              </label>
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            {zh ? '使用节律假设（等效满载 5h 窗）' : 'Schedule (eq. full 5h windows)'}
          </label>
          <select
            value={schedulePreset}
            onChange={(e) => setSchedulePreset(e.target.value as SchedulePresetId)}
            className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
          >
            <option value="workday">{zh ? '工作日（5d × 1.5 窗）' : 'Workday (5d × 1.5)'}</option>
            <option value="heavy_dev">{zh ? '重度开发（6d × 2.0 窗）' : 'Heavy dev (6d × 2.0)'}</option>
            <option value="ceiling">{zh ? '理论上限（24×7）' : 'Ceiling (24×7)'}</option>
          </select>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-zinc-200/80 p-4 text-xs dark:border-zinc-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <strong className="text-sm text-zinc-950 dark:text-zinc-50">{selectedPlan.planName}</strong>
            <span className="ml-2 text-zinc-500">
              {selectedPlan.servedModel} · {zh ? `场景: ${selectedPlan.scenarioId}` : `scenario: ${selectedPlan.scenarioId}`} · {fmtUsd(selectedPlan.monthlyFeeUsd)}/mo
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selectedPlan.sharedPoolId && (
              <span
                className="rounded-full border border-purple-300 bg-purple-50 px-2.5 py-0.5 text-[11px] font-medium text-purple-900 dark:border-purple-800 dark:bg-purple-950/50 dark:text-purple-200"
                data-testid="shared-pool-badge"
              >
                {zh
                  ? `同池共享不可叠加：${selectedPlan.sharedPoolId}`
                  : `Shared pool (non-additive): ${selectedPlan.sharedPoolId}`}
              </span>
            )}
            <span className="rounded-full border border-zinc-300 bg-zinc-50 px-2.5 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
              {selectedPlan.evidenceQuality === 'v2_multi_batch_verified'
                ? (zh ? '证据：v2 多批次实测' : 'Evidence: v2 multi-batch')
                : (zh ? '证据：历史单账户有条件实测（非保证）' : 'Evidence: legacy single-account conditional')}
            </span>
            <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
              {zh ? `窗口覆盖度：${planInput.effectiveCap.coverage}` : `Window coverage: ${planInput.effectiveCap.coverage}`}
            </span>
          </div>
        </div>

        {officialQ === null && paygP === null ? (
          <p className="mt-3 text-zinc-600 dark:text-zinc-400">
            {zh
              ? '请为当前模型分别输入官方折算单价 Q（用于计算订阅容量 C）与购买渠道单价 P（用于对比 PAYG 支出与盈亏平衡）。'
              : 'Enter official list rate Q (to derive plan token capacity C) and/or purchase channel rate P (for PAYG cost & breakeven).'}
          </p>
        ) : mode === 'usage' && evaluation ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <div>
              <div className="text-zinc-500">{zh ? '状态' : 'Status'}</div>
              <div className="mt-0.5 font-mono font-semibold">{evaluation.status}</div>
              <div className="mt-0.5 text-[11px] text-zinc-500">
                {zh ? '订阅月容量 C：' : 'Plan cap C: '}
                {planInput.effectiveCap.coverage === 'complete'
                  ? `${fmtTokensM(planInput.effectiveCap.effectiveTokens.low, zh)}–${fmtTokensM(planInput.effectiveCap.effectiveTokens.high, zh)}`
                  : planInput.effectiveCap.coverage === 'partial'
                    ? `≤ ${fmtTokensM(planInput.effectiveCap.effectiveTokens.high, zh)}`
                    : (zh ? '未知（需输入 Q）' : 'Unknown (enter Q)')}
              </div>
            </div>
            <div>
              <div className="text-zinc-500">{zh ? '实际月支出（含补量）' : 'Actual Monthly Cost'}</div>
              <div className="mt-0.5 font-medium tabular-nums">
                {evaluation.totalCostUsd.high === null
                  ? `${fmtUsd(evaluation.totalCostUsd.low)}–${zh ? '未知' : 'Unknown'}`
                  : `${fmtUsd(evaluation.totalCostUsd.low)}–${fmtUsd(evaluation.totalCostUsd.high)}`}
              </div>
              {evaluation.worstCaseCostUsd !== null && evaluation.totalCostUsd.high === null && (
                <div className="text-[11px] text-zinc-500">
                  {zh ? `最坏情况参考：${fmtUsd(evaluation.worstCaseCostUsd)}` : `Worst-case: ${fmtUsd(evaluation.worstCaseCostUsd)}`}
                </div>
              )}
            </div>
            <div>
              <div className="text-zinc-500">{zh ? '纯 API 支出 / 盈亏平衡点' : 'Pure PAYG / Breakeven'}</div>
              <div className="mt-0.5 font-medium tabular-nums">
                {fmtUsd(usageReport.paygTotalCostUsd)} / {fmtTokensM(evaluation.breakeven.breakevenTokens, zh)}
              </div>
            </div>
            <div>
              <div className="text-zinc-500">{zh ? '确定性推荐资格' : 'Deterministic Rec'}</div>
              <div className="mt-0.5 font-medium">
                {evaluation.eligibleForDeterministicRecommendation
                  ? (zh ? '可比较' : 'Eligible')
                  : (zh ? '不可确定性推荐' : 'Excluded')}
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-2 text-zinc-600 dark:text-zinc-400">
            <div>
              {zh ? '同预算纯付费 API 可得（按 P 计算）：' : 'Pure paid PAYG at budget (using P): '}
              <strong className="tabular-nums text-zinc-900 dark:text-zinc-100">{fmtTokensM(budgetReport.paygTokens, zh)}</strong>
            </div>
            {budgetReport.withinBudgetCompletePlans.map((item) => {
              const apiExtraTokens = spendRemainderOnApi && paygP !== null && item.remainderUsd > 0
                ? (item.remainderUsd / paygP) * 1e6
                : 0;
              const planLow = item.plan.effectiveCap.effectiveTokens.low;
              const planHigh = item.plan.effectiveCap.effectiveTokens.high;
              const missingPForRemainder = spendRemainderOnApi && item.remainderUsd > 0 && paygP === null;
              return (
                <div
                  key={item.plan.planSlug}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5 text-zinc-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-zinc-100"
                  data-testid="budget-complete-plan-result"
                >
                  <div>
                    <strong>{item.plan.planName}</strong>
                    <span className="ml-2 text-zinc-500">
                      {fmtUsd(item.plan.monthlyFeeUsd)}/mo
                      {apiExtraTokens > 0
                        ? ` + ${fmtUsd(item.remainderUsd)} API`
                        : missingPForRemainder
                          ? (zh ? `（缺少 P，剩余预算 ${fmtUsd(item.remainderUsd)} 未使用）` : ` (no P; ${fmtUsd(item.remainderUsd)} remainder unused)`)
                          : ''}
                    </span>
                  </div>
                  <div className="font-medium tabular-nums">
                    {apiExtraTokens > 0
                      ? (zh
                        ? `订阅容量 ${fmtTokensM(planLow, zh)}–${fmtTokensM(planHigh, zh)} + API 补量 ${fmtTokensM(apiExtraTokens, zh)} = 合计 ${fmtTokensM(item.usableTokens.low, zh)}–${fmtTokensM(item.usableTokens.high, zh)}`
                        : `Plan ${fmtTokensM(planLow, zh)}–${fmtTokensM(planHigh, zh)} + API ${fmtTokensM(apiExtraTokens, zh)} = Total ${fmtTokensM(item.usableTokens.low, zh)}–${fmtTokensM(item.usableTokens.high, zh)}`)
                      : `${fmtTokensM(item.usableTokens.low, zh)}–${fmtTokensM(item.usableTokens.high, zh)}`}
                    {item.beatsPaygGuaranteed
                      ? (zh ? '（保证优于纯 API）' : ' (guaranteed > PAYG)')
                      : (budgetReport.paygTokens !== null && item.usableTokens.low !== null && item.usableTokens.low > budgetReport.paygTokens
                        ? (zh ? '（有条件实测估算优于纯 API，非保证）' : ' (conditional estimate > PAYG; not guaranteed)')
                        : '')}
                  </div>
                </div>
              );
            })}
            {budgetReport.overBudgetPlans.length > 0 && (
              <div>{zh ? '所选套餐月费高于当前预算（已折叠为超预算参考）。' : 'Selected plan exceeds monthly budget (folded as over-budget reference).'}</div>
            )}
            {budgetReport.partialCoveragePlans.length > 0 && (() => {
              const pItem = budgetReport.partialCoveragePlans[0];
              const planCapHigh = pItem.plan.effectiveCap.effectiveTokens.high;
              const apiExtraTokens = spendRemainderOnApi && paygP !== null && pItem.remainderUsd > 0
                ? (pItem.remainderUsd / paygP) * 1e6
                : 0;
              const missingPForRemainder = spendRemainderOnApi && pItem.remainderUsd > 0 && paygP === null;
              return (
                <div>
                  {planCapHigh !== null
                    ? (
                      <>
                        {zh ? '所选套餐窗口覆盖度为 partial（仅给上界）：' : 'Selected plan has partial window coverage (upper bound only): '}
                        <strong className="tabular-nums text-zinc-900 dark:text-zinc-100">
                          {apiExtraTokens > 0
                            ? (zh
                              ? `订阅容量 ≤${fmtTokensM(planCapHigh, zh)} + API 补量 ${fmtTokensM(apiExtraTokens, zh)} = 合计 ≤${fmtTokensM(pItem.usableTokens.high, zh)}`
                              : `Plan ≤${fmtTokensM(planCapHigh, zh)} + API ${fmtTokensM(apiExtraTokens, zh)} = Total ≤${fmtTokensM(pItem.usableTokens.high, zh)}`)
                            : `≤${fmtTokensM(planCapHigh, zh)}`}
                        </strong>
                        {missingPForRemainder && (
                          <span className="ml-1.5 text-zinc-500">
                            {zh ? `（缺少 P，剩余预算 ${fmtUsd(pItem.remainderUsd)} 未使用）` : `(no P; ${fmtUsd(pItem.remainderUsd)} remainder unused)`}
                          </span>
                        )}
                      </>
                    )
                    : (zh ? '订阅容量未知（请输入官方折算单价 Q）。' : 'Plan capacity unknown (enter official list rate Q).')}
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* Native <a> intentionally triggers full document navigation into the GA-free isolated /model-detector root. */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-400">
        <span>
          {zh
            ? '当前计算器仅按您手填的单价 P 试算（不会自动关联检测结果）；可另用零 Relay 检测器自测 API 的 CSP-7 推理与响应质量（模型身份定性暂未开放）。'
            : 'This calculator uses only your manually entered rate P (detection results are not automatically applied); you can separately test API CSP-7 reasoning & response quality in the zero-relay detector (identity verdicts are not yet enabled).'}
        </span>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Intentional full document load into GA-free /model-detector root */}
        <a
          href="/model-detector"
          className="shrink-0 font-medium text-blue-600 hover:underline dark:text-blue-400"
          data-testid="calculator-model-detector-link"
        >
          {zh ? '检测 API 响应能力 →' : 'Test API response capability →'}
        </a>
      </div>
    </section>
  );
}
