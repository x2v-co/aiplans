import {
  GOOGLE_ULTRA_5X_PRICING_SOURCE,
  GOOGLE_ULTRA_5X_QUOTA_DATE,
  GOOGLE_ULTRA_5X_QUOTA_LEDGER,
  GOOGLE_ULTRA_5X_QUOTA_REPORT,
  googleAiUltraQuotaCopy,
  googleAiUltraQuotaRows,
} from '@/lib/google-ai-ultra-5x';

export function GoogleAiUltraQuota({ locale }: { locale: string }) {
  const c = googleAiUltraQuotaCopy(locale);
  return <section className="space-y-2" aria-label={c.heading} data-quota-source="x2v-first-party">
    <h4 className="font-semibold">{c.heading}</h4>
    <p className="text-xs">{c.verifiedAt}: <time dateTime={GOOGLE_ULTRA_5X_QUOTA_DATE}>{GOOGLE_ULTRA_5X_QUOTA_DATE}</time></p>
    <div className="overflow-x-auto"><table className="w-full text-left text-xs">
      <thead><tr>{[c.window, c.neon, c.carbon].map(s => <th key={s} className="p-2">{s}</th>)}</tr></thead>
      <tbody>{googleAiUltraQuotaRows(locale).map(([w, neon, carbon]) => <tr key={w} className="border-t">
        <th scope="row" className="p-2 font-medium">{w}</th><td className="p-2">{neon}</td><td className="p-2">{carbon}</td>
      </tr>)}</tbody>
    </table></div>
    {c.notes.map(note => <p key={note} className="text-xs text-zinc-500">{note}</p>)}
    <div className="flex flex-wrap gap-3 text-xs underline">
      <a href={GOOGLE_ULTRA_5X_QUOTA_REPORT}>{c.report}</a>
      <a href={GOOGLE_ULTRA_5X_QUOTA_LEDGER}>{c.ledger}</a>
      <a href={GOOGLE_ULTRA_5X_PRICING_SOURCE} rel="noopener" target="_blank">{c.pricingSource}</a>
    </div>
  </section>;
}
