import type { BenchRecord } from './quota-bench-summary';
import { CodexModelMeasurements } from './codex-model-measurements';
import Link from 'next/link';
import { VolcengineModelMeasurements } from './volcengine-model-measurements';
import { QuotaBenchWindows } from './quota-bench-windows';
import { QuotaBenchUsd, QuotaBenchUsdHeadline } from './quota-bench-usd';
import { QuotaEvidenceLinks } from './quota-note-grid';
import dataset from '../../public/reports/quota-bench-2026-10.json';

export function QuotaBenchResults({ locale, compact = false, recordId }: { locale: string; compact?: boolean; recordId?: string }) {
  const zh = locale === 'zh';
  const fmt = (value: number) => value.toLocaleString(zh ? 'zh-CN' : 'en-US');
  const allRecords = dataset.records as BenchRecord[];
  const records = recordId ? allRecords.filter((r) => r.id === recordId) : allRecords;
  const singleMode = Boolean(recordId);
  return <section className="space-y-4 rounded-lg border p-4" aria-label={zh ? '额度实测数据' : 'Measured quota data'}>
    {!singleMode && <>
      <h2 className="text-lg font-semibold">{zh ? '额度实测数据 · 2026-10' : 'Measured quota data · 2026-10'}</h2>
      <p className="text-sm text-zinc-500">{zh ? '实测记录与条件估算，不是官方额度。' : 'Observations and conditional estimates, not official allowances.'}</p>
    </>}
    {compact ? <Link className="underline" href={`/${locale}/quota-bench`}>{zh ? '查看 Codex、火山与 Cursor 的实测数据和报告' : 'View Codex, Volcengine and Cursor measurements and reports'}</Link> : <>
      {!singleMode && <div className="grid gap-3 sm:grid-cols-2">
        {records.filter(record => record.apiEquivalentUsd).map(record => <div key={record.id} className="space-y-2 rounded-md border p-3">
          <p className="text-sm font-medium">{record.plan}</p>
          <QuotaBenchUsdHeadline record={record} locale={locale} />
          <a className="text-sm underline" href={`#${record.id}`}>{zh ? '查看详情 ↓' : 'Details ↓'}</a>
        </div>)}
      </div>}
      {records.map(record => <article key={record.id} id={record.id} className={`scroll-mt-20 space-y-3 ${singleMode ? '' : 'border-t pt-4'}`}>
        <h3 className="font-semibold">{record.plan} · {record.model}</h3>
        <QuotaBenchUsdHeadline record={record} locale={locale} />
        <p className="text-sm">{record.status === 'pending' ? (zh ? '待核对 · 暂不发布容量' : 'Pending reconciliation · capacity withheld') : (zh ? '有条件实测 · 非官方承诺 · 低置信度' : 'Conditional measurement · not an official allowance · low confidence')} · <time dateTime={record.date}>{record.date}</time></p>
        {record.id === 'codex-pro' && <CodexModelMeasurements locale={locale} />}
        {!record.apiEquivalentUsd && <p className="text-xs text-zinc-500">{zh ? '有条件实测，不是官方额度' : 'Conditional measurement, not an official allowance'}</p>}
        <details className="space-y-3" open={singleMode || undefined}>
          <summary className="cursor-pointer text-sm underline">{zh ? '方法说明与完整口径' : 'Method, full scope and reconciliation'}</summary>
          {!record.tierVerified && <p className="text-sm">{zh ? '套餐档位：未核验' : 'Plan tier: unverified'}</p>}
          <p className="text-sm">{zh ? '原始窗口' : 'Native window'}: {record.window} · {record.calls} {zh ? '轮' : 'calls'} · {zh ? '已用比例' : 'Used'} {record.usedBefore}% → {record.usedAfter}%</p>
          <div className="overflow-x-auto rounded-xl border border-zinc-200/80 dark:border-zinc-800"><table className="w-full text-left text-sm">
            <caption className="sr-only">{record.plan} token usage</caption>
            <thead className="border-b border-zinc-200/80 bg-zinc-50/80 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400"><tr>{(zh ? ['来源', '普通输入', '缓存读取', '输出'] : ['Source', 'Fresh input', 'Cache read', 'Output']).map(x => <th key={x} className="px-4 py-2.5 font-semibold">{x}</th>)}</tr></thead>
            <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80"><tr><td className="px-4 py-2.5 font-medium">Bench</td><td className="px-4 py-2.5 tabular-nums">{fmt(record.tokens.input)}</td><td className="px-4 py-2.5 tabular-nums">{fmt(record.tokens.cacheRead)}</td><td className="px-4 py-2.5 tabular-nums">{fmt(record.tokens.output)}</td></tr>
            {record.controlTokens && <tr><td className="px-4 py-2.5 font-medium">{zh ? '同账号控制会话' : 'Same-account controller'}</td><td className="px-4 py-2.5 tabular-nums">{fmt(record.controlTokens.input)}</td><td className="px-4 py-2.5 tabular-nums">{fmt(record.controlTokens.cacheRead)}</td><td className="px-4 py-2.5 tabular-nums">{fmt(record.controlTokens.output)}</td></tr>}</tbody>
          </table></div>
          <p className="text-xs text-zinc-500">{zh ? '缓存写入均为 0；未标定写入权重。输出包含 reasoning，未重复相加。' : 'Cache writes were zero; write weights are uncalibrated. Output includes reasoning without double-counting.'}</p>
          {record.windowMeasurements && <QuotaBenchWindows windows={record.windowMeasurements} locale={locale} />}
          {!record.windowMeasurements && record.estimate && <p className="rounded-lg bg-zinc-50 px-3.5 py-2 text-sm font-medium dark:bg-zinc-900/50">{zh ? '同负载配比条件区间' : 'Conditional range at the observed mix'}: {fmt(record.estimate.low)}–{fmt(record.estimate.high)} tokens / {record.window}</p>}
          <QuotaBenchUsd record={record} locale={locale} />
          <p className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-4 py-3 text-xs leading-6 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200">{zh ? record.caveats.zh : record.caveats.en}</p>
          {record.measurementReport && (
            <QuotaEvidenceLinks
              links={[
                { href: record.measurementReport, label: zh ? '本次评测过程与计算依据' : 'Measurement process and calculations (Chinese)', kind: 'md' },
                ...(record.measurementData ? [{ href: record.measurementData, label: zh ? '本次读数与逐次用量' : 'Meter readings and per-call usage', kind: 'json' as const }] : []),
              ]}
            />
          )}
          {record.id === 'volcengine-pro' && <VolcengineModelMeasurements locale={locale} />}
        </details>
      </article>)}
      <QuotaEvidenceLinks
        links={[
          { href: '/reports/quota-bench-2026-10.md', label: zh ? '完整实测报告' : 'Full report (Chinese)', kind: 'md' },
          { href: '/reports/quota-bench-2026-10.json', label: zh ? '结构化数据 JSON' : 'Structured data JSON', kind: 'json' },
          { href: '/reports/quota-bench-2026-10-ledger.json', label: zh ? '脱敏用量账本 JSON' : 'Sanitized usage ledger JSON', kind: 'json' },
        ]}
      />
    </>}
  </section>;
}
