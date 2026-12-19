import {
  GOOGLE_ULTRA_5X_PRICING_SOURCE,
  GOOGLE_ULTRA_5X_QUOTA_DATE,
  GOOGLE_ULTRA_5X_QUOTA_LEDGER,
  GOOGLE_ULTRA_5X_QUOTA_REPORT,
  googleAiUltraQuotaCopy,
  googleAiUltraQuotaRows,
} from '@/lib/google-ai-ultra-5x';
import { QuotaEvidenceLinks, QuotaNotesGrid } from '@/components/quota-note-grid';

export function GoogleAiUltraQuota({ locale }: { locale: string }) {
  const c = googleAiUltraQuotaCopy(locale);
  return (
    <section className="space-y-4" aria-label={c.heading} data-quota-source="x2v-first-party">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">{c.heading}</h3>
        <span className="rounded-full border border-zinc-200/80 bg-zinc-50 px-2.5 py-0.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          {c.verifiedAt}: <time dateTime={GOOGLE_ULTRA_5X_QUOTA_DATE} className="font-medium tabular-nums text-zinc-900 dark:text-zinc-100">{GOOGLE_ULTRA_5X_QUOTA_DATE}</time>
        </span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-zinc-200/80 dark:border-zinc-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200/80 bg-zinc-50/80 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400">
            <tr>
              {[c.window, c.neon, c.carbon].map((s) => (
                <th key={s} className="px-4 py-2.5 font-semibold">{s}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
            {googleAiUltraQuotaRows(locale).map(([w, neon, carbon]) => (
              <tr key={w} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-900/40">
                <th scope="row" className="px-4 py-3 font-medium text-zinc-700 dark:text-zinc-300">{w}</th>
                <td className="px-4 py-3 font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">{neon}</td>
                <td className="px-4 py-3 font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">{carbon}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <QuotaNotesGrid notes={c.notes} />

      <QuotaEvidenceLinks
        links={[
          { href: GOOGLE_ULTRA_5X_QUOTA_REPORT, label: c.report, kind: 'md' },
          { href: GOOGLE_ULTRA_5X_QUOTA_LEDGER, label: c.ledger, kind: 'json' },
          { href: GOOGLE_ULTRA_5X_PRICING_SOURCE, label: c.pricingSource, external: true, kind: 'web' },
        ]}
      />
    </section>
  );
}
