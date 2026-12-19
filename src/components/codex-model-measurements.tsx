import data from '../../public/reports/codex-models-2026-10-30.json';
import {
  CODEX_QUOTA_DATE, CODEX_QUOTA_REPORT, CODEX_QUOTA_LEDGER, CODEX_QUOTA_HISTORY,
  codexQuotaCopy, codexQuotaCaveats, codexQuotaModel,
} from '@/lib/codex-pro200';
import { QuotaEvidenceLinks, QuotaNotesGrid } from '@/components/quota-note-grid';

export function CodexModelMeasurements({ locale, modelSlug }: { locale: string; modelSlug?: string }) {
  const zh = locale === 'zh';
  const copy = codexQuotaCopy(locale);
  const fmt = (n: number) => n.toLocaleString(zh ? 'zh-CN' : 'en-US');
  return (
    <section className="space-y-4 border-t border-zinc-200/80 pt-4 dark:border-zinc-800" aria-label={zh ? 'Codex 模型复测' : 'Codex model retest'}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">{copy.heading}</h4>
        <span className="rounded-full border border-zinc-200/80 bg-zinc-50 px-2.5 py-0.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          {copy.verifiedAt}: <time dateTime={CODEX_QUOTA_DATE} className="font-medium tabular-nums text-zinc-900 dark:text-zinc-100">{CODEX_QUOTA_DATE}</time>
        </span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-zinc-200/80 dark:border-zinc-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200/80 bg-zinc-50/80 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400">
            <tr>
              {(zh ? ['模型 / 成功次数', '实际 token 用量', '周容量（条件估计）'] : ['Model / successful calls', 'Measured tokens', 'Weekly capacity (conditional)']).map((s) => (
                <th key={s} className="px-4 py-2.5 font-semibold">{s}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
            {data.records.filter((r) => !modelSlug || r.model === codexQuotaModel(modelSlug)).map((r) => (
              <tr key={r.model} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-900/40" data-measured-model={r.model}>
                <th scope="row" className="px-4 py-3 font-semibold text-zinc-950 dark:text-zinc-50">
                  {r.model}
                  <span className="mt-0.5 block text-xs font-normal text-zinc-500">{r.calls}/{r.attempts} {zh ? '次成功' : 'successful'}</span>
                </th>
                <td className="px-4 py-3 font-medium tabular-nums">{fmt(r.totalTokens)}</td>
                <td className="px-4 py-3 font-semibold tabular-nums text-zinc-950 dark:text-zinc-50" title={r.estimate ? `${fmt(r.estimate.low)}–${fmt(r.estimate.high)}; ${fmt(r.estimate.mid)}` : undefined}>
                  {r.model === 'gpt-6.1-sol' ? copy.solCapacity : copy.astraCapacity}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <QuotaNotesGrid notes={codexQuotaCaveats(locale)} splitPrefix={false} />

      <QuotaEvidenceLinks
        links={[
          { href: CODEX_QUOTA_REPORT, label: copy.report, kind: 'md' },
          { href: CODEX_QUOTA_LEDGER, label: copy.ledger, kind: 'json' },
          { href: CODEX_QUOTA_HISTORY, label: copy.history, kind: 'md' },
        ]}
      />
    </section>
  );
}
