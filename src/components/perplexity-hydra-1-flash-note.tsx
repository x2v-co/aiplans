import {
  PERPLEXITY_HYDRA_1_FLASH_MODEL,
  PERPLEXITY_HYDRA_1_FLASH_ORCHESTRATOR_SOURCE,
  PERPLEXITY_HYDRA_1_FLASH_RATES,
  PERPLEXITY_HYDRA_1_FLASH_SOURCE,
  PERPLEXITY_HYDRA_1_FLASH_VERIFIED,
  perplexityHydra1FlashCopy,
} from '@/lib/perplexity-hydra-1-flash-note';

export function PerplexityHydra1FlashNote({ locale }: { locale: string }) {
  const c = perplexityHydra1FlashCopy(locale);
  const rates = PERPLEXITY_HYDRA_1_FLASH_RATES;
  const usd = (rate: number) => `$${rate.toFixed(2)}`;
  return (
    <section className="mb-8 max-w-4xl space-y-2 rounded-lg border p-4" aria-label={c.heading} data-provider-notice="perplexity-hydra-1-flash">
      <h2 className="text-lg font-semibold">{c.heading}</h2>
      <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">{c.body}</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              {[c.model, c.input, c.output, c.cacheRead].map(label => (
                <th key={label} scope="col" className="whitespace-nowrap px-2 py-2">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-t">
              <th scope="row" className="px-2 py-2 font-medium">{PERPLEXITY_HYDRA_1_FLASH_MODEL}</th>
              {[rates.input, rates.output, rates.cacheRead].map((rate, index) => (
                <td key={index} className="px-2 py-2">{usd(rate)}</td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-sm leading-6">{c.availability}</p>
      <p className="text-sm leading-6">{c.limits}</p>
      <p className="text-xs">{c.verifiedAt}: <time dateTime={PERPLEXITY_HYDRA_1_FLASH_VERIFIED}>{PERPLEXITY_HYDRA_1_FLASH_VERIFIED}</time></p>
      <p className="space-x-3 text-xs">
        <a href={PERPLEXITY_HYDRA_1_FLASH_SOURCE} rel="noopener" target="_blank" className="underline">{c.source}</a>
        <a href={PERPLEXITY_HYDRA_1_FLASH_ORCHESTRATOR_SOURCE} rel="noopener" target="_blank" className="underline">{c.orchestratorSource}</a>
      </p>
    </section>
  );
}
