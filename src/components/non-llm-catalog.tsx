import Link from 'next/link';
import en from '../../messages/en.json';
import zh from '../../messages/zh.json';
import { CatalogProviderLogo } from '@/components/catalog-provider-logo';
import { FormattedCatalogNotes, UsageRatesSection } from '@/components/pricing-facts-layout';
import type { AiCatalogItem } from '@/lib/ai-vertical-catalog';
import { labelNonLlmPriceKey } from '@/lib/non-llm-price-labels';
import { formatCurrencyAmount } from '@/lib/currency';
import { localizedCatalogNotes } from '@/lib/model-description-locale';

export function nonLlmCopy(locale: string) {
  return locale === 'zh' ? zh.nonLlmModels : en.nonLlmModels;
}

export function NonLlmFacts({ item, locale }: { item: AiCatalogItem; locale: string }) {
  const t = nonLlmCopy(locale);
  const priced = item.priceStatus === 'priced';
  const note = localizedCatalogNotes(item, locale);
  const metaItems = [
    item.pricingChannel ? { label: t.channel, value: item.pricingChannel } : null,
    { label: t.verified, value: item.verifiedAt ?? '—' },
    item.releasedAt ? { label: t.released, value: item.releasedAt } : null,
    item.deprecatedAt ? { label: t.deprecated, value: item.deprecatedAt } : null,
    item.shutdownDate ? { label: t.shutdown, value: item.shutdownDate } : null,
    item.replacementModel ? { label: t.successor, value: item.replacementModel } : null,
  ].filter((entry): entry is { label: string; value: string } => entry !== null);

  return (
    <section className="mt-8 rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200/80 pb-5 dark:border-zinc-800">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            {t.pricing}
          </h2>
          {!item.usageRates?.length && (
            <p className="mt-2 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              {priced ? item.pricing : item.priceStatus === 'undisclosed' ? t.undisclosed : t.needsVerification}
            </p>
          )}
        </div>
        <dl className="flex flex-wrap items-center gap-2.5 text-xs">
          {metaItems.map((meta) => (
            <div
              key={meta.label}
              className="flex items-center gap-1.5 rounded-full border border-zinc-200/80 bg-zinc-50/80 px-3 py-1.5 dark:border-zinc-800 dark:bg-zinc-900/60"
            >
              <dt className="text-zinc-500 dark:text-zinc-400">{meta.label}</dt>
              <dd className="font-medium tabular-nums text-zinc-900 dark:text-zinc-100">{meta.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {item.usageRates?.length ? (
        <UsageRatesSection
          rates={item.usageRates}
          currency={item.currency}
          priced={priced}
          locale={locale}
        />
      ) : null}

      {item.slug === 'moondream-cloud' && (
        <p className="mt-4 rounded-lg bg-zinc-50 px-3.5 py-2.5 text-sm leading-6 text-zinc-600 dark:bg-zinc-900/50 dark:text-zinc-300">
          {t.visionNote}
        </p>
      )}

      {note && <FormattedCatalogNotes note={note} locale={locale} />}

      {item.needsVerification?.length ? (
        <div className="mt-5 rounded-xl border border-amber-200/80 bg-amber-50/70 p-4 text-sm text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200">
          <ul className="space-y-1.5">
            {item.needsVerification.map(entry => (
              <li key={entry}>
                <span className="font-semibold">{t.needsVerification}:</span> {entry}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {item.sourceUrls?.length ? (
        <div className="mt-5 flex flex-wrap gap-3 border-t border-zinc-200/80 pt-4 text-sm dark:border-zinc-800">
          {item.sourceUrls.map(source => (
            <a
              className="text-blue-600 hover:underline dark:text-blue-400"
              key={source.url}
              href={source.url}
              target="_blank"
              rel="noreferrer"
            >
              {source.label}
            </a>
          ))}
        </div>
      ) : null}
    </section>
  );
}

export function NonLlmCatalog({ items, locale }: { items: AiCatalogItem[]; locale: string }) {
  const t = nonLlmCopy(locale);
  const label = (key: string) => labelNonLlmPriceKey(key, locale);
  return <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{items.map(item => {
    const priced = item.priceStatus === 'priced';
    const rates = (item.usageRates ?? []).filter(rate => Number.isFinite(rate.price)).slice(0, 3);
    return <Link key={item.slug} href={`/${locale}/${item.kind}s/${item.slug}`} className="group block h-full min-w-0">
      <article className="flex h-full flex-col rounded-xl border bg-white p-5 transition-colors hover:border-blue-300 hover:bg-blue-50/40 dark:bg-zinc-950 dark:hover:border-blue-800 dark:hover:bg-blue-950/20">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <CatalogProviderLogo item={item} size={36} />
            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold group-hover:text-blue-600">{item.name}</h2>
              <p className="truncate text-sm text-zinc-500">{item.provider}</p>
            </div>
          </div>
          <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs ${item.status === 'available' ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300' : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400'}`}>{item.status}</span>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          {priced && rates.length ? rates.map(rate => <div key={`${rate.priceKind}/${rate.unit}`} className="min-w-0">
            <dt className="truncate text-xs text-zinc-500">{label(rate.priceKind)}</dt>
            <dd className="truncate font-medium">{rate.approximate ? '≈' : ''}{formatCurrencyAmount(rate.price, item.currency)} <span className="font-normal text-zinc-500">/ {label(rate.unit)}</span></dd>
          </div>) : <div className="col-span-2"><dt className="text-xs text-zinc-500">{t.pricing}</dt><dd className="line-clamp-2">{priced ? item.pricing : item.priceStatus === 'undisclosed' ? t.undisclosed : t.needsVerification}</dd></div>}
        </dl>
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-4 text-xs text-zinc-500">
          {item.pricingChannel && <span>{t.channel}: {item.pricingChannel}</span>}
          <span>{t.verified}: {item.verifiedAt ?? '—'}</span>
        </div>
      </article>
    </Link>;
  })}</div>;
}
