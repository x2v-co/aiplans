import { ChannelRouteNote } from './channel-route-note';
import PricingChannelTable from './pricing-channel-table';
import { AFFILIATE_LINK_REL, affiliateDisclosureText, getServerAffiliateConfig, resolveOutboundLink, type AffiliateConfig } from '@/lib/affiliate-links';
import { ExternalLink } from 'lucide-react';
import { LimitedTimeOfferMark } from '@/components/limited-time-offer';
import { isRealPrice, pricingDate, pricingLabel, type buildModelPricingSeo, type PricingChannel } from '@/lib/model-pricing-seo';
import type { ModelUsagePriceRow } from '@/lib/model-usage-prices';
import ModelUsagePrices from './model-usage-prices';

/** The channel name is the access point: a bare row label leaves the cheapest offer unreachable. */
function ChannelName({ row, locale, config }: { row: PricingChannel; locale: string; config: AffiliateConfig }) {
  const name = row.providers?.name || (locale === 'zh' ? '渠道' : 'Channel');
  const outbound = resolveOutboundLink(row.providers?.website, row.providers?.slug, config);
  if (!outbound) return <>{name}</>;
  return (
    <>
      <a
        href={outbound.href}
        target="_blank"
        rel={outbound.affiliate ? AFFILIATE_LINK_REL : 'noopener noreferrer'}
        className="inline-flex items-center gap-1 text-blue-600 hover:underline dark:text-blue-400"
        aria-label={locale === 'zh' ? `访问 ${name} 官网` : `Visit ${name} website`}
      >
        {name}
        <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
      </a>
      {outbound.affiliate && <span className="block max-w-64 text-xs font-normal text-zinc-500">{affiliateDisclosureText(locale)}</span>}
    </>
  );
}

export default function ModelPricingSummary({ pricing, locale, now, affiliateConfig = getServerAffiliateConfig(), officialUsagePrices = [] }: {
  pricing: ReturnType<typeof buildModelPricingSeo>; locale: string; now: Date;
  affiliateConfig?: AffiliateConfig;
  officialUsagePrices?: ModelUsagePriceRow[];
}) {
  const isZh = locale === 'zh';
  // Usage-billed models (TTS per 1K characters, video per second...) have no
  // input/output/cache token columns; say their unit instead of "1M tokens".
  const usageMode = pricing.mode === 'usage';
  const unitNoun = isZh ? pricing.unit.zh : pricing.unit.en;
  const headers = usageMode
    ? [isZh ? '渠道' : 'Channel', isZh ? '价格' : 'Rate', isZh ? '更新 / 核验日期' : 'Updated / verified on']
    : [isZh ? '渠道' : 'Channel', isZh ? '输入 / 1M' : 'Input / 1M', isZh ? '输出 / 1M' : 'Output / 1M',
      isZh ? '缓存读取 / 1M' : 'Cache read / 1M', isZh ? '更新 / 核验日期' : 'Updated / verified on'];
  // Partial token quotes follow ranked rows and never compete for lowest input.
  const partial = usageMode ? [] : pricing.channels.filter(row =>
    !pricing.official.includes(row) && !isRealPrice(row.input_price_per_1m) &&
    (isRealPrice(row.output_price_per_1m) || isRealPrice(row.cached_input_price_per_1m)));
  const preview = pricing.tableChannels.length ? pricing.tableChannels : partial.slice(0, 3);
  const tableChannels = officialUsagePrices.length > 0
    ? preview.filter(row => !pricing.official.includes(row)) : preview;
  const additional = [...pricing.pricedChannels, ...partial].filter(row => !preview.includes(row));
  const renderRow = (row: PricingChannel, index: number) => (
    <tr key={row.id ?? index} className="border-b last:border-0">
      <th scope="row" className="min-w-64 px-2 py-2 align-top font-medium">
        <ChannelName row={row} locale={locale} config={affiliateConfig} />
        {pricing.official.includes(row) && <span className="ml-2">{isZh ? '官方' : 'Official'}</span>}
        {row === pricing.cheapest && <span className="ml-2 text-green-700 dark:text-green-400">{isZh ? '最低输入价' : 'Lowest input'}</span>}
        <ChannelRouteNote providerSlug={row.providers?.slug} modelSlug={pricing.modelSlug} locale={locale} />
        <LimitedTimeOfferMark row={row} locale={locale} now={now} />
      </th>
      {usageMode ? <td className="px-2 py-2 whitespace-nowrap">—</td> : <>
      <td className="px-2 py-2 whitespace-nowrap">{pricingLabel(row.input_price_per_1m, row.currency)}</td>
      <td className="px-2 py-2 whitespace-nowrap">{pricingLabel(row.output_price_per_1m, row.currency)}</td>
      <td className="px-2 py-2 whitespace-nowrap">{pricingLabel(row.cached_input_price_per_1m, row.currency)}</td></>}
      <td className="px-2 py-2 whitespace-nowrap">{pricingDate(row) || '—'}</td>
    </tr>
  );
  return (
    <section className="mb-6 min-w-0 max-w-full rounded-lg border p-4" aria-label={isZh ? 'API 定价速览' : 'API pricing at a glance'}>
      <h2 className="mb-3 text-lg font-semibold">{usageMode
        ? (isZh ? `API 价格速览（按${unitNoun}计费）` : `API pricing at a glance (per ${unitNoun})`)
        : (isZh ? 'API 价格与 token 费用速览' : 'API pricing and token costs at a glance')}</h2>
      <p className="mb-2 text-sm text-zinc-600 dark:text-zinc-400">
        {pricing.updatedOn ? <>{isZh ? '更新于' : 'Updated on'} <time dateTime={pricing.updatedOn}>{pricing.updatedOn}</time></> : pricing.updateText}
        {' · '}{usageMode
          ? (isZh ? `各币种原始报价 / 每${unitNoun}` : `Published currencies / per ${unitNoun}`)
          : (isZh ? '各币种原始报价 / 每百万 tokens；最低按输入价格排序' : 'Published currencies / per 1M tokens; cheapest ranked by input')}
      </p>
      <PricingChannelTable locale={locale} usageMode={usageMode} extraRows={additional.map(renderRow)}
        count={tableChannels.length + additional.length + Number(officialUsagePrices.length > 0)}>
        <caption className="sr-only">{isZh ? '各渠道 API 定价' : 'API pricing by channel'}</caption>
        <thead><tr className="border-b">
          {headers.map((label, index) =>
            <th key={label} scope="col" className={`px-2 py-2 whitespace-nowrap ${index === 0 ? 'min-w-64' : index === headers.length - 1 ? 'min-w-48' : 'min-w-32'}`}>{label}</th>)}
        </tr></thead>
        <tbody>
          {officialUsagePrices.length > 0 && <tr className="border-b"><th scope="row" className="px-2 py-2">{isZh ? '官方' : 'Official'}</th>
            <td colSpan={usageMode ? 2 : 4} className="px-2 py-2"><ModelUsagePrices rows={officialUsagePrices} locale={locale} /></td></tr>}
          {pricing.official.length === 0 && officialUsagePrices.length === 0 && <tr className="border-b"><th scope="row" className="px-2 py-2">{isZh ? '官方' : 'Official'}</th>
            <td colSpan={usageMode ? 2 : 4} className="px-2 py-2">{isZh ? '暂无官方报价' : 'No official quote recorded'}</td></tr>}
          {tableChannels.map(renderRow)}
          {tableChannels.length === 0 && officialUsagePrices.length === 0 && <tr><td colSpan={headers.length} className="px-2 py-2">{isZh ? '暂无可用渠道报价' : 'No channel quotes available'}</td></tr>}
        </tbody>
      </PricingChannelTable>
      <p className="mt-4 max-w-4xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">{pricing.costAnswer}</p>
      <p className="mt-2 text-xs text-zinc-500">{isZh ? '— 表示价格或日期未记录。跨币种排名使用汇率换算。' : '— means the price or date is not recorded. Cross-currency ranking uses exchange rates.'}</p>
    </section>
  );
}
