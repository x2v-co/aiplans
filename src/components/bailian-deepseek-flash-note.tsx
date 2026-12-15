import {
  BAILIAN_DEEPSEEK_FLASH_SOURCE,
  BAILIAN_DEEPSEEK_FLASH_VERIFIED,
  bailianDeepSeekFlashCopy,
} from '@/lib/bailian-deepseek-flash-note';

export function BailianDeepSeekFlashNote({ locale }: { locale: string }) {
  const c = bailianDeepSeekFlashCopy(locale);
  return (
    <section className="mb-8 max-w-4xl space-y-2 rounded-lg border p-4" aria-label={c.heading} data-provider-notice="bailian-deepseek-flash-1214">
      <h2 className="text-lg font-semibold">{c.heading}</h2>
      <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">{c.body}</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              {[c.region, c.peakInput, c.peakOutput, c.offPeakInput, c.offPeakOutput].map(label => (
                <th key={label} scope="col" className="whitespace-nowrap px-2 py-2">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {c.rows.map(row => (
              <tr key={row.region} className="border-t">
                <th scope="row" className="px-2 py-2 font-medium">{row.label}</th>
                {[row.peakInput, row.peakOutput, row.offPeakInput, row.offPeakOutput].map((rate, index) => (
                  <td key={index} className="px-2 py-2">{rate}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm leading-6">{c.timing}</p>
      <p className="text-xs">{c.verifiedAt}: <time dateTime={BAILIAN_DEEPSEEK_FLASH_VERIFIED}>{BAILIAN_DEEPSEEK_FLASH_VERIFIED}</time></p>
      <a href={BAILIAN_DEEPSEEK_FLASH_SOURCE} rel="noopener" target="_blank" className="text-xs underline">{c.source}</a>
    </section>
  );
}
