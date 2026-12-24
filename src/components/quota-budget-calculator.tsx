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
  type UsageMixV2,
  type UsageSchedule,
  type WindowKind,
} from '@/lib/quota/engine';

export type CalculatorSeedPlan = {
  planSlug: string;
  planName: string;
  providerName: string;
  servedModel: string;
  scenarioId: string;
  monthlyFeeUsd: number;
  allowOverageApi: boolean;
  sharedPoolId?: string;
  knownActiveWindows: WindowKind[];
  /** Per-window API USD value ranges (converted to tokens using the reference official blended price). */
  measuredWindowUsd: Partial<Record<WindowKind, { low: number; high: number }>>;
};

export type QuotaBudgetCalculatorProps = {
  locale: string;
  seedPlans: CalculatorSeedPlan[];
  referenceChannels: PaygChannelInput[];
};

type Mode = 'usage' | 'budget';
type MixPresetId = 'coding_high_cache_no_write' | 'coding_high_cache_with_write' | 'chat_standard';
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
  referenceChannels,
}: QuotaBudgetCalculatorProps) {
  const zh = locale === 'zh';
  const [mode, setMode] = useState<Mode>('usage');
  const [mixPreset, setMixPreset] = useState<MixPresetId>('coding_high_cache_no_write');
  const [schedulePreset, setSchedulePreset] = useState<SchedulePresetId>('workday');
  const [targetTokensM, setTargetTokensM] = useState<number>(50);
  const [monthlyBudgetUsd, setMonthlyBudgetUsd] = useState<number>(100);
  const [spendRemainderOnApi, setSpendRemainderOnApi] = useState<boolean>(true);
  const [showOverBudget, setShowOverBudget] = useState<boolean>(false);

  const mix: UsageMixV2 = STANDARD_MIXES_V2[mixPreset];
  const schedule: UsageSchedule = STANDARD_SCHEDULES[schedulePreset];

  const computed = useMemo(() => {
    // Convert measured USD windows into token capacities using the first complete official reference channel
    // (or skip plans whose window conversion has no valid reference blended price).
    const officialRef = referenceChannels[0];
    const refBlended = officialRef
      ? (officialRef.prices.input * mix.inputPct
        + officialRef.prices.cacheRead * mix.cacheReadPct
        + (officialRef.prices.cacheWrite ?? (officialRef.prices.cacheWriteBasis === 'official_equals_input' ? officialRef.prices.input : 0)) * mix.cacheWritePct
        + officialRef.prices.output * mix.outputPct) / 100
      : 1;
    const safeRefPrice = refBlended > 0 ? refBlended : 1;

    const plans: PlanCapacityInput[] = seedPlans.map((sp) => {
      const measuredWindows = (Object.entries(sp.measuredWindowUsd) as [WindowKind, { low: number; high: number }][])
        .map(([windowKind, usd]) => ({
          windowKind,
          tokensRange: {
            low: (usd.low / safeRefPrice) * 1e6,
            high: (usd.high / safeRefPrice) * 1e6,
          },
        }));

      const effectiveCap = effectiveMonthlyCapV2({
        measuredWindows,
        knownActiveWindows: sp.knownActiveWindows,
        schedule,
      });

      return {
        planSlug: sp.planSlug,
        planName: sp.planName,
        providerName: sp.providerName,
        servedModel: sp.servedModel,
        scenarioId: sp.scenarioId,
        monthlyFeeUsd: sp.monthlyFeeUsd,
        allowOverageApi: sp.allowOverageApi,
        sharedPoolId: sp.sharedPoolId,
        effectiveCap,
      };
    });

    const usageReport = evaluateByTargetUsage({
      targetMonthlyTokens: Math.max(0, targetTokensM) * 1e6,
      plans,
      channels: referenceChannels,
      mix,
    });
    const budgetReport = evaluateByBudget({
      monthlyBudgetUsd: Math.max(0, monthlyBudgetUsd),
      spendRemainderOnApi,
      plans,
      channels: referenceChannels,
      mix,
    });

    return { usageReport, budgetReport };
  }, [mix, monthlyBudgetUsd, referenceChannels, schedule, seedPlans, spendRemainderOnApi, targetTokensM]);

  const { usageReport, budgetReport } = computed;
  const bestPaid = usageReport.paygBaseline.bestPaidChannel;

  return (
    <section
      id="calculator"
      className="mt-8 scroll-mt-20 rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-950"
      data-testid="quota-budget-calculator"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            {zh ? '订阅 vs API 预算与盈亏平衡计算器（v2 口径）' : 'Subscription vs. API Budget & Breakeven Calculator (v2)'}
          </h2>
          <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
            {zh
              ? '严格区分满额摊销单价与你的实际单价；未测完整窗口（partial）不进入确定性推荐，同池模型不可叠加。'
              : 'Separates full-utilization unit price from your actual unit price; partial-coverage plans are excluded from deterministic rankings and shared pools are non-additive.'}
          </p>
        </div>
        <div className="flex rounded-lg border border-zinc-200 p-0.5 text-xs dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setMode('usage')}
            className={`rounded-md px-3 py-1.5 font-medium transition-colors ${mode === 'usage' ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950' : 'text-zinc-600 dark:text-zinc-400'}`}
          >
            {zh ? '按目标月用量算支出' : 'By target usage'}
          </button>
          <button
            type="button"
            onClick={() => setMode('budget')}
            className={`rounded-md px-3 py-1.5 font-medium transition-colors ${mode === 'budget' ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950' : 'text-zinc-600 dark:text-zinc-400'}`}
          >
            {zh ? '按月预算算容量' : 'By monthly budget'}
          </button>
        </div>
      </div>

      <div className="mt-4 grid gap-4 rounded-xl border border-zinc-100 bg-zinc-50/70 p-4 sm:grid-cols-3 dark:border-zinc-800/80 dark:bg-zinc-900/40">
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            {mode === 'usage'
              ? (zh ? '目标月用量（百万 Tokens / MTok）' : 'Target monthly usage (MTok)')
              : (zh ? '目标月预算（USD）' : 'Monthly budget (USD)')}
          </label>
          {mode === 'usage' ? (
            <input
              type="number"
              min={0}
              step={10}
              value={targetTokensM}
              onChange={(e) => setTargetTokensM(Number(e.target.value) || 0)}
              className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
            />
          ) : (
            <div className="mt-1.5 space-y-2">
              <input
                type="number"
                min={0}
                step={10}
                value={monthlyBudgetUsd}
                onChange={(e) => setMonthlyBudgetUsd(Number(e.target.value) || 0)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
              />
              <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                <input
                  type="checkbox"
                  checked={spendRemainderOnApi}
                  onChange={(e) => setSpendRemainderOnApi(e.target.checked)}
                />
                {zh ? '余钱自动按最优付费 API 补量' : 'Spend remaining budget on best paid API'}
              </label>
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            {zh ? '负载配比预设（4 分项互斥）' : 'Workload mix (4-way exclusive)'}
          </label>
          <select
            value={mixPreset}
            onChange={(e) => setMixPreset(e.target.value as MixPresetId)}
            className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          >
            <option value="coding_high_cache_no_write">
              {zh ? '高缓存编码（不含写入：2.5 / 97 / 0 / 0.5）' : 'High-cache coding (no write: 2.5 / 97 / 0 / 0.5)'}
            </option>
            <option value="coding_high_cache_with_write">
              {zh ? '高缓存编码（含 2% 写入：2.0 / 95.5 / 2.0 / 0.5）' : 'High-cache coding (2% write: 2.0 / 95.5 / 2.0 / 0.5)'}
            </option>
            <option value="chat_standard">
              {zh ? '常规对话（75 / 0 / 0 / 25）' : 'Standard chat (75 / 0 / 0 / 25)'}
            </option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            {zh ? '使用节律假设（等效满载 5h 窗数）' : 'Schedule assumption (eq. full 5h windows)'}
          </label>
          <select
            value={schedulePreset}
            onChange={(e) => setSchedulePreset(e.target.value as SchedulePresetId)}
            className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          >
            <option value="workday">{zh ? '工作日（5 天 × 1.5 满载窗/天）' : 'Workday (5d × 1.5 full windows/day)'}</option>
            <option value="heavy_dev">{zh ? '重度开发（6 天 × 2.0 满载窗/天）' : 'Heavy dev (6d × 2.0 full windows/day)'}</option>
            <option value="ceiling">{zh ? '理论上限（7 天 × 4.8 窗/天，不睡眠上限）' : 'Theoretical ceiling (24×7 max)'}</option>
          </select>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-zinc-600 dark:text-zinc-400">
        <span>
          {zh ? '参考付费 API 基线：' : 'Paid PAYG baseline: '}
          <strong className="text-zinc-900 dark:text-zinc-100">
            {bestPaid
              ? `${bestPaid.channel.providerName} (${fmtUsd(bestPaid.blendedPricePerMTok)}/MTok)`
              : (zh ? '无完整价格渠道（缺缓存写入价）' : 'No complete channel (missing cache-write price)')}
          </strong>
        </span>
        {mode === 'usage' && usageReport.paygTotalCostUsd !== null && (
          <span>
            {zh ? '纯 PAYG 支出：' : 'Pure PAYG cost: '}
            <strong className="tabular-nums text-zinc-900 dark:text-zinc-100">{fmtUsd(usageReport.paygTotalCostUsd)}</strong>
          </span>
        )}
        {usageReport.paygBaseline.incompleteChannels.length > 0 && (
          <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            {zh
              ? `${usageReport.paygBaseline.incompleteChannels.length} 个渠道因缺缓存写入价已退出排名`
              : `${usageReport.paygBaseline.incompleteChannels.length} channel(s) excluded (missing cache-write price)`}
          </span>
        )}
        {usageReport.hasConditionalFreeOption && (
          <span className="rounded bg-blue-100 px-2 py-0.5 text-blue-900 dark:bg-blue-950 dark:text-blue-200">
            {zh ? '含有限额免费渠道（不作全量零支出推荐，保留付费基准）' : 'Conditional free tier exists (paid baseline retained)'}
          </span>
        )}
      </div>

      {mode === 'usage' ? (
        <div className="mt-4 space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2 pr-3 font-medium">{zh ? '套餐 / 模型' : 'Plan / Model'}</th>
                  <th className="py-2 pr-3 font-medium">{zh ? '月费' : 'Fee'}</th>
                  <th className="py-2 pr-3 font-medium">{zh ? '实际月支出' : 'Actual Cost'}</th>
                  <th className="py-2 pr-3 font-medium">{zh ? '你的实际单价' : 'Actual $/MTok'}</th>
                  <th className="py-2 pr-3 font-medium">{zh ? '满额摊销单价' : 'Full-Cap $/MTok'}</th>
                  <th className="py-2 pr-3 font-medium">{zh ? '盈亏平衡点' : 'Breakeven'}</th>
                  <th className="py-2 font-medium">{zh ? '结论' : 'Verdict'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {usageReport.recommendedPlans.map((item) => (
                  <tr key={item.plan.planSlug}>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-zinc-900 dark:text-zinc-100">{item.plan.planName}</div>
                      <div className="text-[11px] text-zinc-500">{item.plan.servedModel}</div>
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">{fmtUsd(item.plan.monthlyFeeUsd)}</td>
                    <td className="py-2.5 pr-3 font-medium tabular-nums">
                      {item.totalCostUsd.low === item.totalCostUsd.high
                        ? fmtUsd(item.totalCostUsd.low)
                        : `${fmtUsd(item.totalCostUsd.low)}–${fmtUsd(item.totalCostUsd.high)}`}
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">
                      {item.actualUnitPricePerMTok.low === item.actualUnitPricePerMTok.high
                        ? fmtUsd(item.actualUnitPricePerMTok.low)
                        : `${fmtUsd(item.actualUnitPricePerMTok.low)}–${fmtUsd(item.actualUnitPricePerMTok.high)}`}
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums text-zinc-500">
                      {`${fmtUsd(item.fullUtilizationUnitPricePerMTok.low)}–${fmtUsd(item.fullUtilizationUnitPricePerMTok.high)}`}
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">{fmtTokensM(item.breakeven.breakevenTokens, zh)}</td>
                    <td className="py-2.5">{item.paygComparison}</td>
                  </tr>
                ))}
                {usageReport.recommendedPlans.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-4 text-center text-zinc-500">
                      {zh ? '当前条件下暂无可给出确定性覆盖推荐的完整窗口套餐。' : 'No complete-coverage plan qualifies for deterministic recommendation under current inputs.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {usageReport.unverifiedOrExcludedPlans.length > 0 && (
            <details className="rounded-xl border border-zinc-200/80 p-3 text-xs dark:border-zinc-800">
              <summary className="cursor-pointer font-medium text-zinc-700 dark:text-zinc-300">
                {zh
                  ? `未进入确定性推荐的套餐（${usageReport.unverifiedOrExcludedPlans.length} 个：部分窗口未测 / 容量不足 / 零用量）`
                  : `Excluded from deterministic ranking (${usageReport.unverifiedOrExcludedPlans.length}: partial coverage / insufficient cap / zero usage)`}
              </summary>
              <ul className="mt-2 space-y-1.5 text-zinc-600 dark:text-zinc-400">
                {usageReport.unverifiedOrExcludedPlans.map((item) => (
                  <li key={item.plan.planSlug}>
                    <strong>{item.plan.planName}</strong> ({item.plan.servedModel}) — {item.status}
                    {item.worstCaseCostUsd !== null ? ` · worst-case ${fmtUsd(item.worstCaseCostUsd)}` : ''}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      ) : (
        <div className="mt-4 space-y-3 text-xs">
          <div className="text-zinc-600 dark:text-zinc-400">
            {zh ? '同预算纯付费 API 可得容量：' : 'Pure paid PAYG capacity at this budget: '}
            <strong className="tabular-nums text-zinc-900 dark:text-zinc-100">{fmtTokensM(budgetReport.paygTokens, zh)}</strong>
          </div>
          <ul className="space-y-2">
            {budgetReport.withinBudgetCompletePlans.map((item) => (
              <li key={item.plan.planSlug} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                <div>
                  <span className="font-medium text-zinc-900 dark:text-zinc-100">{item.plan.planName}</span>
                  <span className="ml-2 text-zinc-500">{fmtUsd(item.plan.monthlyFeeUsd)}/mo</span>
                </div>
                <div className="tabular-nums">
                  {fmtTokensM(item.usableTokens.low, zh)}–{fmtTokensM(item.usableTokens.high, zh)}
                </div>
              </li>
            ))}
          </ul>
          {budgetReport.overBudgetPlans.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowOverBudget((v) => !v)}
                className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                {showOverBudget
                  ? (zh ? '收起超预算套餐' : 'Hide over-budget plans')
                  : (zh ? `展开超预算参考（${budgetReport.overBudgetPlans.length} 个）` : `Show over-budget reference (${budgetReport.overBudgetPlans.length})`)}
              </button>
              {showOverBudget && (
                <ul className="mt-2 space-y-1 text-zinc-500">
                  {budgetReport.overBudgetPlans.map((item) => (
                    <li key={item.plan.planSlug}>
                      {item.plan.planName} — {fmtUsd(item.plan.monthlyFeeUsd)}/mo ({zh ? '超出当前月预算' : 'above budget'})
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
