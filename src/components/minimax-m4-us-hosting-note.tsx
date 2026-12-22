import {
  MINIMAX_M4_US_HOSTING_ENDPOINT,
  MINIMAX_M4_US_HOSTING_MODELS_SOURCE,
  MINIMAX_M4_US_HOSTING_RATES,
  MINIMAX_M4_US_HOSTING_SOURCE,
  MINIMAX_M4_US_HOSTING_VERIFIED,
  minimaxM4UsHostingCopy,
} from '@/lib/minimax-m4-us-hosting-note';

function usd(rate: number) {
  // Two decimals for whole cents (1.20, 0.15); three for 0.075.
  const text = Math.round(rate * 1000) % 10 === 0 ? rate.toFixed(2) : rate.toFixed(3);
  return '$' + text;
}

export function MiniMaxM4UsHostingNote({ locale }: { locale: string }) {
  const c = minimaxM4UsHostingCopy(locale);
  const rows = [MINIMAX_M4_US_HOSTING_RATES.m4, MINIMAX_M4_US_HOSTING_RATES.highspeed];
  return (
    <section className="mb-8 max-w-4xl space-y-2 rounded-lg border p-4" aria-label={c.heading} data-provider-notice="minimax-m4-us-hosting">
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
            {rows.map(row => (
              <tr key={row.model} className="border-t">
                <th scope="row" className="px-2 py-2 font-medium">{row.model}</th>
                <td className="px-2 py-2">{usd(row.input)}</td>
                <td className="px-2 py-2">{usd(row.output)}</td>
                <td className="px-2 py-2">{usd(row.cacheRead)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm leading-6">{c.endpoint}</p>
      <p className="text-xs">{c.verifiedAt}: <time dateTime={MINIMAX_M4_US_HOSTING_VERIFIED}>{MINIMAX_M4_US_HOSTING_VERIFIED}</time></p>
      <p className="space-x-3 text-xs">
        <a href={MINIMAX_M4_US_HOSTING_SOURCE} rel="noopener" target="_blank" className="underline">{c.source}</a>
        <a href={MINIMAX_M4_US_HOSTING_MODELS_SOURCE} rel="noopener" target="_blank" className="underline">{c.modelsSource}</a>
      </p>
    </section>
  );
}
