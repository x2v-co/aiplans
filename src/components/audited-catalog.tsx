import Link from 'next/link';
import { videoPriceForDisplay } from '@/lib/video-output-sort';
import type { AiCatalogItem } from '@/lib/ai-vertical-catalog';
import { formatCurrencyAmount } from '@/lib/currency';
import { catalogBillingUnit } from '@/lib/catalog-billing-unit';
import { localizedCatalogNotes } from '@/lib/model-description-locale';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { CatalogProviderLogo } from '@/components/catalog-provider-logo';
import { FormattedCatalogNotes, UsageRatesSection } from '@/components/pricing-facts-layout';

export function auditedPrice(item: AiCatalogItem, locale: string): string {
  if (item.priceStatus === 'not-public') return locale === 'zh' ? '未公开价格' : 'Price not public';
  if (item.priceStatus !== 'priced') return locale === 'zh' ? '待核验' : 'Needs verification';
  if (['decision-model', 'embedding-model', 'rerank-model'].includes(item.kind)) return item.pricing;
  if (item.kind === 'video-model' && item.videoOutputPrices && item.videoOutputPrices.length > 1) {
    return item.videoOutputPrices.map(q =>
      q.currency + ' ' + auditedPrice(videoPriceForDisplay(item, q), locale)).join(' · ');
  }
  if (item.pricePerUnit == null) return '—';
  const money = (value: number) => formatCurrencyAmount(value.toLocaleString('en-US', {
    useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 4,
  }), item.currency);
  const range = item.pricePerUnitHigh == null ? '' : `–${money(item.pricePerUnitHigh)}`;
  const zh = locale === 'zh';
  const units: Partial<Record<NonNullable<AiCatalogItem['billingUnit']>, string>> = {
    per_request: zh ? '次请求' : 'request',
    per_song: zh ? '首' : 'song',
    per_minute: zh ? '分钟' : 'minute',
    per_second: zh ? '秒' : 'second',
    per_token: 'token',
    per_1m_tokens: item.kind === 'video-model'
      ? (zh ? '百万视频输出 tokens' : '1M video output tokens')
      : (zh ? '百万 tokens' : '1M tokens'),
  };
  const billingUnit = catalogBillingUnit(item);
  const unit = billingUnit && units[billingUnit];
  if (!unit) return item.pricing || '—';
  const headline = `${item.approximatePrice ? '≈' : ''}${money(item.pricePerUnit)}${range} / ${unit}`;
  const rate = item.videoTokensPerSecond;
  if (item.kind !== 'video-model' || billingUnit !== 'per_1m_tokens' ||
      rate == null || !Number.isFinite(rate) || rate <= 0 || !item.resolutionTier) return headline;
  const estimated = formatCurrencyAmount((item.pricePerUnit * rate / 1_000_000).toFixed(2), item.currency);
  const context = `${zh ? '推算' : 'estimated'}, ${item.resolutionTier}, ${rate.toLocaleString('en-US')} tokens/s`;
  return `${headline}; ≈${estimated} / ${zh ? '秒' : 'second'} (${context})`;
}

export function AuditedPricingFacts({ item, locale }: { item: AiCatalogItem; locale: string }) {
  const zh = locale === 'zh';
  const note = localizedCatalogNotes(item, locale);
  const money = (value: number | null | undefined) => value == null ? '—' : formatCurrencyAmount(value, item.currency);
  const priced = item.priceStatus === 'priced';
  const statusLabel = item.priceStatus === 'needs-verification'
    ? (zh ? '待核验' : 'Needs verification')
    : item.priceStatus === 'priced'
      ? (zh ? '已标价' : 'Priced')
      : item.priceStatus === 'not-public'
        ? (zh ? '未公开价格' : 'Price not public')
        : item.priceStatus ?? '—';
  const statusTone = item.priceStatus === 'priced'
    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
    : item.priceStatus === 'needs-verification'
      ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300'
      : 'border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300';

  const headline = auditedPrice(item, locale);
  const compactHeadline = headline.length > 48;

  return (
    <section className="mt-8 rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200/80 pb-5 dark:border-zinc-800">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            {zh ? '价格与核验' : 'Pricing and verification'}
          </h2>
          <p className={compactHeadline
            ? 'mt-2 max-w-3xl text-base font-medium leading-6 text-zinc-800 dark:text-zinc-200'
            : 'mt-2 text-2xl font-bold tracking-tight tabular-nums text-zinc-950 dark:text-zinc-50'}
          >
            {headline}
          </p>
        </div>
        <dl className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5 rounded-full border border-zinc-200/80 bg-zinc-50/80 px-3 py-1.5 dark:border-zinc-800 dark:bg-zinc-900/60">
            <dt className="text-zinc-500 dark:text-zinc-400">{zh ? '价格状态' : 'Price status'}</dt>
            <dd>
              <span className={`inline-flex items-center rounded-full border px-2 py-0.5 font-medium ${statusTone}`}>
                {statusLabel}
              </span>
            </dd>
          </div>
          <div className="flex items-center gap-1.5 rounded-full border border-zinc-200/80 bg-zinc-50/80 px-3 py-1.5 dark:border-zinc-800 dark:bg-zinc-900/60">
            <dt className="text-zinc-500 dark:text-zinc-400">{zh ? '核验日期' : 'Verified'}</dt>
            <dd className="font-medium tabular-nums text-zinc-900 dark:text-zinc-100">{item.verifiedAt ?? '—'}</dd>
          </div>
        </dl>
      </div>

      {item.kind === 'decision-model' && (
        <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/40">
            <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{zh ? '每百万输入 token' : 'Per 1M input tokens'}</dt>
            <dd className="mt-1 text-base font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">{money(item.inputPricePer1M)}</dd>
          </div>
          <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/40">
            <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{zh ? '每百万输出 token' : 'Per 1M output tokens'}</dt>
            <dd className="mt-1 text-base font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">{money(item.outputPricePer1M)}</dd>
          </div>
          <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/40">
            <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{zh ? '每百万次任务' : 'Per 1M tasks'}</dt>
            <dd className="mt-1 text-base font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">{money(item.pricePer1MTasks)}</dd>
          </div>
          <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/40">
            <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{zh ? '上下文' : 'Context'}</dt>
            <dd className="mt-1 text-base font-semibold text-zinc-950 dark:text-zinc-50">{item.contextWindowLabel ?? '—'}</dd>
          </div>
        </dl>
      )}

      {item.usageRates?.length ? (
        <UsageRatesSection
          rates={item.usageRates}
          currency={item.currency}
          priced={priced}
          locale={locale}
        />
      ) : null}

      {note && <FormattedCatalogNotes note={note} locale={locale} />}

      {item.needsVerification?.length ? (
        <div className="mt-5 rounded-xl border border-amber-200/80 bg-amber-50/70 p-4 text-sm text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200">
          <ul className="space-y-1.5">
            {item.needsVerification.map(entry => (
              <li key={entry}>
                <span className="font-semibold">{zh ? '待核验' : 'Needs verification'}:</span> {entry}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

export function DecisionModelCatalog({ items, locale }: { items: AiCatalogItem[]; locale: string }) {
  const zh = locale === 'zh';
  const money = (item: AiCatalogItem, price: number | null | undefined) => price == null ? '—' : formatCurrencyAmount(price, item.currency);
  return <><DecisionModelCards items={items} locale={locale} /><div className="mt-8 overflow-x-auto rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800 dark:bg-zinc-950"><table className="w-full text-left text-sm">
    <thead className="border-b border-zinc-200/80 bg-zinc-50/80 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400"><tr>{[zh ? '模型' : 'Model', zh ? '每百万输入 token（原币种）' : 'Per 1M input tokens (native currency)', zh ? '每百万输出 token（原币种）' : 'Per 1M output tokens (native currency)', zh ? '每百万次任务（原币种）' : 'Per 1M tasks (native currency)', zh ? '状态 / 核验' : 'Status / verification', zh ? '来源' : 'Sources'].map(h => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
    <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80">{items.map(item => <tr key={item.slug} className="align-top hover:bg-zinc-50/50 dark:hover:bg-zinc-900/30">
      <td className="px-4 py-3.5"><Link className="font-semibold text-blue-600 hover:underline dark:text-blue-400" href={`/${locale}/decision-models/${item.slug}`}>{item.name}</Link><p className="mt-0.5 text-xs text-zinc-500">{item.provider}</p>{item.contextWindowLabel && <p className="mt-1 text-xs text-zinc-500">{item.contextWindowLabel}{item.status === 'preview' && ` · ${zh ? '公开预览' : 'Public preview'}`}</p>}</td>
      <td className="whitespace-nowrap px-4 py-3.5 font-medium tabular-nums">{money(item, item.inputPricePer1M)}</td><td className="whitespace-nowrap px-4 py-3.5 font-medium tabular-nums">{money(item, item.outputPricePer1M)}</td><td className="whitespace-nowrap px-4 py-3.5 font-medium tabular-nums">{money(item, item.pricePer1MTasks)}</td>
      <td className="max-w-md px-4 py-3.5"><span className="font-medium text-zinc-900 dark:text-zinc-100">{item.priceStatus === 'priced' ? (zh ? '已标价' : 'Priced') : (zh ? '待核验' : 'Needs verification')}</span><p className="mt-0.5 text-xs tabular-nums text-zinc-500">{item.verifiedAt}</p>{item.notes && <p className="mt-1.5 text-xs leading-5 text-zinc-500 dark:text-zinc-400">{item.notes}</p>}</td>
      <td className="px-4 py-3.5 text-xs">{item.sourceUrls?.map(source => <a key={source.url} className="mb-1 block text-blue-600 hover:underline dark:text-blue-400" href={source.url} target="_blank" rel="noreferrer">{source.label}</a>) ?? '—'}</td>
    </tr>)}</tbody>
  </table><p className="border-t border-zinc-200/80 bg-zinc-50/50 px-4 py-3 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/30">{zh ? '— 表示未知；审计未提供每百万次任务的价格，不能从 token 价格推算。' : '— means unknown. The audit supplies no per-million-task prices; token prices cannot determine task prices.'}</p></div></>;
}

/** Card view shared with the other vertical pages (Card + provider logo); the table below stays the source of exact prices. */
export function DecisionModelCards({ items, locale }: { items: AiCatalogItem[]; locale: string }) {
  const zh = locale === 'zh';
  return <section className="mt-8" aria-labelledby="decision-model-cards-heading" data-testid="decision-model-cards">
    <h2 id="decision-model-cards-heading" className="text-2xl font-bold">{zh ? '模型卡片' : 'Model cards'}</h2>
    <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-4">{items.filter(item => item.slug).map(item =>
      <Link key={item.slug} href={`/${locale}/decision-models/${item.slug}`} className="block h-full min-w-0">
        <Card className="h-full overflow-hidden transition-colors hover:border-blue-300 hover:bg-blue-50/40 dark:hover:border-blue-800 dark:hover:bg-blue-950/20">
          <CardContent className="flex h-full min-w-0 flex-col p-5">
            <div className="flex items-center gap-2"><CatalogProviderLogo item={item} size={24} className="rounded-md" />
              <p className="truncate text-xs font-medium uppercase tracking-wide text-zinc-500">{item.provider}</p></div>
            <h3 className="mt-2 text-lg font-bold">{item.name}</h3>
            <p className="mt-3 flex-1 text-sm leading-6 text-zinc-600 dark:text-zinc-400">{auditedPrice(item, locale)}</p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              <Badge variant="secondary">{item.priceStatus === 'priced' ? (zh ? '已标价' : 'Priced') : (zh ? '待核验' : 'Needs verification')}</Badge>
              {item.status === 'preview' && <Badge variant="outline">{zh ? '公开预览' : 'Public preview'}</Badge>}
              {item.contextWindowLabel && <Badge variant="outline" className="max-w-full truncate" title={item.contextWindowLabel}>{item.contextWindowLabel}</Badge>}
            </div>
          </CardContent>
        </Card>
      </Link>)}</div>
  </section>;
}

/** Shared source-backed rate table for embeddings and rerankers. */
export function EmbeddingModelCatalog({ items, locale }: { items: AiCatalogItem[]; locale: string }) {
  const zh = locale === 'zh';
  return <div className="mt-8 overflow-x-auto rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800 dark:bg-zinc-950"><table className="w-full text-left text-sm">
    <thead className="border-b border-zinc-200/80 bg-zinc-50/80 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400"><tr>{[zh ? '模型' : 'Model', zh ? '价格' : 'Pricing', zh ? '状态 / 核验' : 'Status / verification', zh ? '来源' : 'Sources'].map(h => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
    <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80">{items.map(item => <tr key={item.slug} className="align-top hover:bg-zinc-50/50 dark:hover:bg-zinc-900/30">
      <td className="w-48 px-4 py-4"><Link className="font-semibold text-blue-600 hover:underline dark:text-blue-400" href={`/${locale}/${item.kind === 'rerank-model' ? 'rerank-models' : 'embedding-models'}/${item.slug}`}>{item.name}</Link><p className="mt-0.5 text-xs text-zinc-500">{item.provider}</p></td>
      <td className="px-4 py-4"><p className="font-semibold text-zinc-950 dark:text-zinc-50">{item.pricing}</p>{item.notes && <p className="mt-1.5 max-w-2xl text-xs leading-5 text-zinc-500 dark:text-zinc-400">{item.notes}</p>}</td>
      <td className="whitespace-nowrap px-4 py-4"><Badge variant="secondary">{item.shutdownDate ? (zh ? '已下线' : 'Shut down') : item.status}</Badge><p className="mt-1.5 text-xs tabular-nums text-zinc-500">{item.verifiedAt}</p></td>
      <td className="w-44 px-4 py-4 text-xs">{item.sourceUrls?.map(source => <a key={source.url} className="mb-1 block text-blue-600 hover:underline dark:text-blue-400" href={source.url} target="_blank" rel="noreferrer">{source.label}</a>)}</td>
    </tr>)}</tbody>
  </table></div>;
}
