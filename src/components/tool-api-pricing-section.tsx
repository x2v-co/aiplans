import { TOOL_API_PRICES, formatToolPrice } from '@/lib/tool-api-pricing';
import { ToolkitFunCallout } from '@/components/toolkit-fun-callout';

/** Static, source-cited usage prices for search, fetch, file and speech tools. */
export function ToolApiPricingSection({ locale }: { locale: string }) {
  const l = locale === 'zh' ? 'zh' : 'en';
  return (
    <section id="tool-pricing" className="container mx-auto max-w-6xl px-4 py-10">
      <h2 className="text-2xl font-bold mb-2">{l === 'zh' ? '联网搜索、抓取、文件解析与语音 API 价格' : 'Search, fetch, file parse and speech API pricing'}</h2>
      <p className="text-sm text-zinc-500 mb-4">
        {l === 'zh' ? '官方公布的按次或按计费单位价格，模型 token 费用另计。每行附官方来源与核验日期。' : 'Official per-call or per published-unit prices; model token costs are separate. Each row links its official source and verification date.'}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b">
              <th className="py-2 pr-4">{l === 'zh' ? '厂商' : 'Provider'}</th>
              <th className="py-2 pr-4">{l === 'zh' ? '工具' : 'Tool'}</th>
              <th className="py-2 pr-4">{l === 'zh' ? '价格 / 计费单位' : 'Price / billing unit'}</th>
              <th className="py-2 pr-4">Token</th>
              <th className="py-2 pr-4">{l === 'zh' ? '说明' : 'Notes'}</th>
              <th className="py-2">{l === 'zh' ? '来源' : 'Source'}</th>
            </tr>
          </thead>
          <tbody>
            {TOOL_API_PRICES.map(row => (
              <tr key={`${row.providerSlug}-${row.tool}`} className="border-b align-top">
                <td className="py-2 pr-4 font-medium">{row.provider}</td>
                <td className="py-2 pr-4">{row.tool}</td>
                <td className="py-2 pr-4 whitespace-nowrap">{formatToolPrice(row, l)}</td>
                <td className="py-2 pr-4">{row.tokens[l]}</td>
                <td className="py-2 pr-4 text-zinc-600">{row.note?.[l] ?? '—'}</td>
                <td className="py-2"><a href={row.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">{l === 'zh' ? '官方' : 'Official'}</a> <span className="text-zinc-400">{row.verifiedAt}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ToolkitFunCallout variant="tool-pricing" locale={l} className="mt-6" />
    </section>
  );
}
