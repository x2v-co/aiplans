import {
  TOGETHER_DEEPSEEK_FLASH_1214_ROWS,
  TOGETHER_DEEPSEEK_FLASH_1214_SOURCE,
  TOGETHER_DEEPSEEK_FLASH_1214_VERIFIED,
  togetherDeepSeekFlash1214Copy,
} from '@/lib/together-deepseek-flash-1214-note';

export function TogetherDeepSeekFlash1214Note({ locale }: { locale: string }) {
  const c = togetherDeepSeekFlash1214Copy(locale);
  return (
    <section className="mb-8 max-w-4xl space-y-2 rounded-lg border p-4" aria-label={c.heading} data-provider-notice="together-deepseek-flash-1214">
      <h2 className="text-lg font-semibold">{c.heading}</h2>
      <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">{c.body}</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              {[c.model, c.input, c.cachedInput, c.output].map(label => (
                <th key={label} scope="col" className="whitespace-nowrap px-2 py-2">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {TOGETHER_DEEPSEEK_FLASH_1214_ROWS.map(row => (
              <tr key={row.model} className="border-t">
                <th scope="row" className="px-2 py-2 font-medium">{row.model}</th>
                {[row.rates.input, row.rates.cachedInput, row.rates.output].map((rate, index) => (
                  <td key={index} className="px-2 py-2">{`$${rate}`}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm leading-6">{c.previousVersion}</p>
      <p className="text-xs">{c.verifiedAt}: <time dateTime={TOGETHER_DEEPSEEK_FLASH_1214_VERIFIED}>{TOGETHER_DEEPSEEK_FLASH_1214_VERIFIED}</time></p>
      <a href={TOGETHER_DEEPSEEK_FLASH_1214_SOURCE} rel="noopener" target="_blank" className="text-xs underline">{c.source}</a>
    </section>
  );
}
