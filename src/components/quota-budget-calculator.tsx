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
   * User-supplied blended API price (USD / MTok) for the SELECTED model only.
   * Never hardcoded to a single cross-model price: when left empty, breakeven & API
   * overage remain explicitly uncomputed rather than fabricated.
   */
  const [customBlendedPriceInput, setCustomBlendedPriceInput] = useState<string>('');

  const selectedPlan = seedPlans.find((p) => p.planSlug === selectedPlanSlug) ?? seedPlans[0] ?? null;
  const schedule: UsageSchedule = STANDARD_SCHEDULES[schedulePreset];

  const userBlendedPrice = useMemo(() => {
    const trimmed = customBlendedPriceInput.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    return Number.isFinite(num) && num > 0 ? num : null;
  }, [customBlendedPriceInput]);

  const computed = useMemo(() => {
    if (!selectedPlan) return null;

    // Only convert measured USD windows to token counts when the user supplies a model-specific
    // official blended price; otherwise keep token capacity unmeasured rather than substituting
    // another model's price.
    const measuredWindows = userBlendedPrice !== null
      ? (Object.entries(selectedPlan.measuredWindowUsd) as [WindowKind, { low: number; high: number }][])
        .map(([windowKind, usd]) => ({
          windowKind,
          tokensRange: {
            low: (usd.low / userBlendedPrice) * 1e6,
            high: (usd.high / userBlendedPrice) * 1e6,
          },
        }))
      : [];

    const effectiveCap = effectiveMonthlyCapV2({
      measuredWindows,
      knownActiveWindows: selectedPlan.knownActiveWindows,
      schedule,
    });

    const planInput: PlanCapacityInput = {
      planSlug: selectedPlan.planSlug,
      planName: selectedPlan.planName,
      providerName: selectedPlan.providerName,
      servedModel: selectedPlan.servedModel,
      scenarioId: selectedPlan.scenarioId,
      monthlyFeeUsd: selectedPlan.monthlyFeeUsd,
      allowOverageApi: selectedPlan.allowOverageApi,
      sharedPoolId: selectedPlan.sharedPoolId,
      effectiveCap,
    };

    const channels: PaygChannelInput[] = userBlendedPrice !== null
      ? [{
        providerSlug: 'user-supplied-model-rate',
        providerName: zh ? '用户输入该模型混合单价' : 'User-supplied model blended rate',
        modelSlug: selectedPlan.servedModel,
        prices: {
          input: userBlendedPrice,
          cacheRead: userBlendedPrice,
          cacheWrite: userBlendedPrice,
          cacheWriteBasis: 'official_equals_input',
          output: userBlendedPrice,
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
  }, [monthlyBudgetUsd, schedule, selectedPlan, spendRemainderOnApi, targetTokensM, userBlendedPrice, zh]);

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
              ? '按「套餐 + 模型 + 实测场景」独立隔离计算，不混用跨模型标价；缺少完整生效窗口清单的套餐标记为 partial，不进入确定性推荐。'
              : 'Isolated per (plan, model, scenario) with no shared cross-model pricing; plans lacking a verified active-window registry remain partial and are excluded from deterministic recommendations.'}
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

      <div className="mt-4 grid gap-4 rounded-xl border border-zinc-100 bg-zinc-50/70 p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-zinc-800/80 dark:bg-zinc-900/40">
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
                {`${p.planName} · ${p.servedModel} (${p.scenarioId})`}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            {zh ? '该模型自身 API 混合单价 ($/MTok)' : 'Model-specific blended API rate ($/MTok)'}
          </label>
          <input
            type="number"
            min={0}
            step={0.1}
            value={customBlendedPriceInput}
            onChange={(e) => setCustomBlendedPriceInput(e.target.value)}
            placeholder={zh ? '输入该模型单价后启用 Token 折算' : 'Enter rate to compute tokens & breakeven'}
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
          <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
            {zh ? `窗口覆盖度：${planInput.effectiveCap.coverage}` : `Window coverage: ${planInput.effectiveCap.coverage}`}
          </span>
        </div>

        {userBlendedPrice === null ? (
          <p className="mt-3 text-zinc-600 dark:text-zinc-400">
            {zh
              ? '当前尚未输入该模型自身 API 混合单价。为避免跨模型混用标价失真，请输入该模型在你的负载下的混合单价（$/MTok）后查看 Token 折算与盈亏平衡点。'
              : 'Enter a model-specific blended API rate ($/MTok) above to project token bounds and breakeven without mixing list prices across models.'}
          </p>
        ) : mode === 'usage' && evaluation ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <div>
              <div className="text-zinc-500">{zh ? '状态' : 'Status'}</div>
              <div className="mt-0.5 font-mono font-semibold">{evaluation.status}</div>
            </div>
            <div>
              <div className="text-zinc-500">{zh ? '实际月支出（含补量）' : 'Actual Monthly Cost'}</div>
              <div className="mt-0.5 font-medium tabular-nums">
                {evaluation.totalCostUsd.high === null
                  ? `${fmtUsd(evaluation.totalCostUsd.low)}–${zh ? '未知（partial）' : 'Unknown (partial)'}`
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
                  : (zh ? '不可确定性推荐（窗口未完整核验）' : 'Excluded (unverified coverage)')}
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-1 text-zinc-600 dark:text-zinc-400">
            <div>
              {zh ? '同预算纯 API 可得：' : 'Pure PAYG at budget: '}
              <strong className="tabular-nums text-zinc-900 dark:text-zinc-100">{fmtTokensM(budgetReport.paygTokens, zh)}</strong>
            </div>
            {budgetReport.overBudgetPlans.length > 0 && (
              <div>{zh ? '所选套餐月费高于当前预算（已折叠为超预算参考）。' : 'Selected plan exceeds monthly budget (folded as over-budget reference).'}</div>
            )}
            {budgetReport.partialCoveragePlans.length > 0 && (
              <div>
                {zh ? '所选套餐窗口覆盖度为 partial，仅可给出容量上界：' : 'Selected plan has partial window coverage; upper bound only: '}
                <strong className="tabular-nums">{fmtTokensM(budgetReport.partialCoveragePlans[0].usableTokens.high, zh)}</strong>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
