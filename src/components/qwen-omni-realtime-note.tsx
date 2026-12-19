import {
  QWEN_OMNI_REALTIME_SOURCE,
  QWEN_OMNI_REALTIME_VERIFIED,
  qwenOmniRealtimeCopy,
} from '@/lib/qwen-omni-realtime-note';

export function QwenOmniRealtimeNote({ locale }: { locale: string }) {
  const c = qwenOmniRealtimeCopy(locale);
  return (
    <section
      className="mb-8 max-w-4xl space-y-2 rounded-lg border p-4"
      aria-label={c.heading}
      data-provider-notice="qwen-omni-realtime"
    >
      <h2 className="text-lg font-semibold">{c.heading}</h2>
      <p className="text-sm leading-6">{c.billingRule}</p>
      <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">{c.unitNote}</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              {[c.region, c.model, c.inputTextImage, c.inputAudio, c.outputText, c.outputAudio].map(label => (
                <th key={label} scope="col" className="whitespace-nowrap px-2 py-2">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {c.rows.map(row => (
              <tr key={`${row.region}-${row.model}`} className="border-t">
                <th scope="row" className="px-2 py-2 font-medium">{row.regionLabel}</th>
                <td className="whitespace-nowrap px-2 py-2 font-mono text-xs">{row.model}</td>
                {[row.inputTextImage, row.inputAudio, row.outputText, row.outputAudio].map((rate, index) => (
                  <td key={index} className="whitespace-nowrap px-2 py-2">{`¥${rate}`}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs">{c.verifiedAt}: <time dateTime={QWEN_OMNI_REALTIME_VERIFIED}>{QWEN_OMNI_REALTIME_VERIFIED}</time></p>
      <a href={QWEN_OMNI_REALTIME_SOURCE} rel="noopener" target="_blank" className="text-xs underline">{c.source}</a>
    </section>
  );
}
