import {
  CLAUDE_PRO_QUOTA_DATE, CLAUDE_PRO_QUOTA_LEDGER, CLAUDE_PRO_QUOTA_REPORT, CLAUDE_PRO_QUOTA_SOURCE,
  claudeProQuotaCopy, claudeProQuotaNotes, claudeProQuotaRows,
} from '@/lib/claude-pro-opus55';
import { QuotaEvidenceLinks, QuotaNotesGrid } from '@/components/quota-note-grid';

export function ClaudeProQuota({ locale }: { locale: string }) {
  const c = claudeProQuotaCopy(locale);
  return (
    <section className="space-y-4" aria-label={c.heading} data-quota-source="x2v-first-party">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">{c.heading}</h3>
        <span className="rounded-full border border-zinc-200/80 bg-zinc-50 px-2.5 py-0.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          {c.verifiedAt}: <time dateTime={CLAUDE_PRO_QUOTA_DATE} className="font-medium tabular-nums text-zinc-900 dark:text-zinc-100">{CLAUDE_PRO_QUOTA_DATE}</time>
        </span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-zinc-200/80 dark:border-zinc-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200/80 bg-zinc-50/80 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400">
            <tr>
              {[c.window, c.outputHeavy, c.agentic].map((s) => (
                <th key={s} className="px-4 py-2.5 font-semibold">{s}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
            {claudeProQuotaRows(locale).map(([w, o, a]) => (
              <tr key={w} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-900/40">
                <th scope="row" className="px-4 py-3 font-medium text-zinc-700 dark:text-zinc-300">{w}</th>
                <td className="px-4 py-3 font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">{o}</td>
                <td className="px-4 py-3 font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">{a}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <QuotaNotesGrid notes={claudeProQuotaNotes(locale)} splitPrefix={false} />

      <QuotaEvidenceLinks
        links={[
          { href: CLAUDE_PRO_QUOTA_SOURCE, label: c.source, external: true, kind: 'web' },
          { href: CLAUDE_PRO_QUOTA_REPORT, label: c.report, kind: 'md' },
          { href: CLAUDE_PRO_QUOTA_LEDGER, label: c.ledger, kind: 'json' },
        ]}
      />
    </section>
  );
}
