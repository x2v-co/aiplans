import Image from 'next/image';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { WORLD_MODEL_RESEARCH_NOTES, type AiCatalogItem } from '@/lib/ai-vertical-catalog';
import { formatWorldMoney, worldModelLabels, worldModelMinuteCost, worldModelPrice, worldModelsByCostPerMinute } from '@/lib/world-model-pricing';
import { getVerticalProviderLogo } from '@/lib/vertical-provider-logos';

export function WorldModelWarnings({ item, locale }: { item: AiCatalogItem; locale: string }) {
  if (!item.needsVerification?.length) return null;
  return (
    <div className="mt-3 text-sm text-amber-800 dark:text-amber-300">
      <p className="font-semibold">{worldModelLabels(locale).warnings}</p>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {item.needsVerification.map((warning) => <li key={warning}>{warning}</li>)}
      </ul>
    </div>
  );
}

function PriceStatus({ item, locale }: { item: AiCatalogItem; locale: string }) {
  return <Badge variant="outline">{item.priceStatus ? worldModelLabels(locale)[item.priceStatus] : '—'}</Badge>;
}

function realtimeLabel(item: AiCatalogItem, locale: string): string {
  return item.realtime == null ? '—' : worldModelLabels(locale)[item.realtime ? 'yes' : 'no'];
}

export function WorldModelCatalog({ items, locale }: { items: AiCatalogItem[]; locale: string }) {
  const labels = worldModelLabels(locale);
  const costs = worldModelsByCostPerMinute(items);
  return (
    <>
      <div className="overflow-x-auto rounded-xl border bg-white dark:bg-zinc-950">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-zinc-50 dark:bg-zinc-900">
            <tr>{[labels.product, labels.priceStatus, labels.price, labels.cost, labels.resolution, labels.fps, labels.realtime, labels.license, labels.verified, labels.sources].map((label) => (
              <th key={label} scope="col" className="whitespace-nowrap px-4 py-3 font-semibold">{label}</th>
            ))}</tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const logo = item.providerLogoUrl ?? getVerticalProviderLogo(item.providerSlug);
              return (
              <tr key={item.slug} className="border-b align-top last:border-b-0">
                <th scope="row" className="min-w-72 px-4 py-4 font-normal">
                  <Link href={`/${locale}/world-models/${item.slug}`} className="flex items-center gap-2 font-semibold text-blue-600 hover:underline">
                    {logo && <Image src={logo} alt="" width={28} height={28} className="h-7 w-7 rounded-md object-contain" />}
                    {item.name}
                  </Link>
                  <p className="mt-1 text-zinc-500">{item.provider} · {item.status}</p>
                  <p className="mt-2">{item.pricing}</p>
                  {item.accessNote && <p className="mt-1 text-zinc-500">{item.accessNote}</p>}
                  <WorldModelWarnings item={item} locale={locale} />
                </th>
                <td className="px-4 py-4"><PriceStatus item={item} locale={locale} /></td>
                <td className="whitespace-nowrap px-4 py-4">{worldModelPrice(item, locale)}</td>
                <td className="whitespace-nowrap px-4 py-4">{worldModelMinuteCost(item, locale)}</td>
                <td className="px-4 py-4">{item.resolutionTier ?? '—'}</td>
                <td className="px-4 py-4">{item.fps ?? '—'}</td>
                <td className="px-4 py-4">{realtimeLabel(item, locale)}</td>
                <td className="min-w-40 px-4 py-4">{item.license ?? '—'}</td>
                <td className="whitespace-nowrap px-4 py-4">{item.verifiedAt ?? '—'}</td>
                <td className="px-4 py-4">{item.sourceUrls?.map((source) => (
                  <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="mb-2 block text-blue-600 hover:underline">{source.publisher}</a>
                )) ?? '—'}</td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <aside className="mt-6 rounded-xl border p-5" aria-label={labels.research}>
        <h3 className="text-lg font-bold">{labels.research}</h3>
        <ul className="mt-3 space-y-2 text-sm">
          {WORLD_MODEL_RESEARCH_NOTES.map((note) => (
            <li key={note.name}>
              <a href={note.url} target="_blank" rel="noreferrer" className="font-semibold text-blue-600 hover:underline">{note.name}</a>
              {' · '}{locale === 'zh' ? note.descriptionZh : note.description}
            </li>
          ))}
        </ul>
      </aside>
      <section className="mt-10" aria-labelledby="world-model-minute-cost-heading">
        <h3 id="world-model-minute-cost-heading" className="text-2xl font-bold">{labels.cost}</h3>
        <p className="mt-2 text-sm text-zinc-500">{labels.costNote}</p>
        <ol className="mt-4 space-y-2">
          {costs.map((item) => (
            <li key={item.slug} className="flex justify-between gap-4 rounded-lg border p-4">
              <Link href={`/${locale}/world-models/${item.slug}`} className="text-blue-600 hover:underline">{item.name}</Link>
              <span>{worldModelMinuteCost(item, locale)} / {locale === 'zh' ? '分钟' : 'minute'}</span>
            </li>
          ))}
        </ol>
        {costs.length === 0 && <p className="mt-4">—</p>}
      </section>
    </>
  );
}

export function WorldModelFacts({ item, locale }: { item: AiCatalogItem; locale: string }) {
  const labels = worldModelLabels(locale);
  const allFields: Array<{ label: string; value: string; alwaysShow?: boolean }> = [
    { label: labels.price, value: worldModelPrice(item, locale), alwaysShow: true },
    { label: labels.billingUnit, value: item.billingUnit ? labels[item.billingUnit] : '—' },
    { label: labels.currency, value: item.currency ?? '—' },
    { label: labels.cost, value: worldModelMinuteCost(item, locale) },
    { label: labels.resolution, value: item.resolutionTier ?? '—' },
    { label: labels.fps, value: item.fps == null ? '—' : String(item.fps) },
    { label: labels.realtime, value: realtimeLabel(item, locale) },
    { label: labels.session, value: item.maxSessionLen ?? '—' },
    { label: labels.memory, value: item.memoryHorizon ?? '—' },
    { label: labels.output, value: item.outputType?.map((output) => labels[output]).join(', ') || '—' },
    { label: labels.access, value: item.accessNote ?? '—' },
    { label: labels.license, value: item.license ?? '—' },
    { label: labels.hardware, value: item.selfHostHw ?? '—' },
    { label: labels.verified, value: item.verifiedAt ?? '—', alwaysShow: true },
  ];
  const visibleFields = allFields.filter((f) => f.alwaysShow || f.value !== '—');
  return (
    <section className="mt-8 rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-950" aria-label={labels.priceStatus}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/80 pb-4 dark:border-zinc-800">
        <h2 className="text-lg font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">{labels.priceStatus}</h2>
        <PriceStatus item={item} locale={locale} />
      </div>
      <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {visibleFields.map(({ label, value }) => (
          <div key={label} className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/40">
            <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</dt>
            <dd className="mt-1 text-sm font-semibold text-zinc-950 dark:text-zinc-50">{value}</dd>
          </div>
        ))}
      </dl>
      <WorldModelWarnings item={item} locale={locale} />
      {!!item.benchmarkSummaries?.length && (
        <div className="mt-5 flex flex-wrap gap-2">
          {item.benchmarkSummaries.map((summary) => (
            <Badge key={`${summary.benchmarkSlug}-${summary.taskName}-${summary.metricName}`} variant="secondary">
              {summary.benchmarkName} · {summary.taskName} · {summary.metricName}: {summary.value}{summary.unit === 'percent' ? '%' : ` ${summary.unit ?? ''}`}
            </Badge>
          ))}
        </div>
      )}
    </section>
  );
}

export function WorldModelTiers({ item, locale }: { item: AiCatalogItem; locale: string }) {
  const labels = worldModelLabels(locale);
  return (
    <section className="mt-8 rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-950">
      <h2 className="text-lg font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">{labels.tiers}</h2>
      {item.planTiers?.length ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {item.planTiers.map((tier) => (
            <div key={tier.name} className="flex flex-col rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-4 text-sm dark:border-zinc-800 dark:bg-zinc-900/40">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-semibold text-zinc-950 dark:text-zinc-50">{tier.name}</h3>
                <span className="text-base font-bold tabular-nums text-zinc-950 dark:text-zinc-50">
                  {formatWorldMoney(tier.price, tier.currency, locale)}
                </span>
              </div>
              <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
                {labels.credits}: <span className="font-medium tabular-nums text-zinc-900 dark:text-zinc-100">{tier.credits?.toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US') ?? '—'}</span>
              </p>
              {tier.note && <p className="mt-2 border-t border-zinc-200/70 pt-2 text-xs leading-5 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">{tier.note}</p>}
            </div>
          ))}
        </div>
      ) : <p className="mt-4 text-sm text-zinc-500">—</p>}
    </section>
  );
}
