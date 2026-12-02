import Link from 'next/link';
import { ArrowRight, Layers, Scale } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { WhitelistProviderPairSummary } from '@/lib/compare-provider-pairs-cache';

export function FeaturedProviderPairs({
  locale,
  pairs,
  heading,
  description,
  className = '',
}: {
  locale: string;
  pairs: readonly WhitelistProviderPairSummary[];
  heading?: string;
  description?: string;
  className?: string;
}) {
  if (pairs.length === 0) return null;
  const isZh = locale === 'zh';

  const resolvedHeading =
    heading ?? (isZh ? '热门 API 渠道对比' : 'Popular API provider comparisons');
  const resolvedDescription =
    description
    ?? (isZh
      ? '横向对比主流 API 聚合商、云平台与原厂渠道的重叠模型单价、中位费率、国内直连及支付方式。'
      : 'Compare overlapping model token rates, median pricing, model coverage, and regional billing across leading API providers and aggregators.');

  return (
    <section
      className={`mt-12 rounded-xl border bg-white p-6 dark:bg-zinc-900 ${className}`.trim()}
      aria-labelledby="featured-provider-pairs-heading"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="featured-provider-pairs-heading" className="flex items-center gap-2 text-xl font-bold">
            <Scale className="h-5 w-5 text-blue-600" aria-hidden="true" />
            {resolvedHeading}
          </h2>
          <p className="mt-1 text-sm text-zinc-500">{resolvedDescription}</p>
        </div>
        <Link
          href={`/${locale}/providers`}
          className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:underline"
        >
          {isZh ? '查看全部供应商' : 'Browse all providers'}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {pairs.slice(0, 12).map((pair) => {
          const nameA = isZh ? pair.nameAZh : pair.nameAEn;
          const nameB = isZh ? pair.nameBZh : pair.nameBEn;
          return (
            <Link
              key={pair.pairSlug}
              href={`/${locale}/compare/providers/${pair.pairSlug}`}
              className="group flex flex-col justify-between rounded-lg border border-zinc-200/90 bg-zinc-50/50 p-3.5 transition-colors hover:border-blue-400 hover:bg-blue-50/40 dark:border-zinc-800 dark:bg-zinc-950/60 dark:hover:border-blue-700"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-semibold text-zinc-900 group-hover:text-blue-600 dark:text-zinc-100 dark:group-hover:text-blue-400">
                  {nameA} vs {nameB}
                </span>
                <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400 group-hover:text-blue-600" aria-hidden="true" />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                <span>
                  {isZh
                    ? `${pair.modelCountA} vs ${pair.modelCountB} 款标准模型`
                    : `${pair.modelCountA} vs ${pair.modelCountB} standard models`}
                </span>
                {pair.overlapCount > 0 && (
                  <Badge variant="secondary" className="gap-1 px-1.5 py-0 text-[10px]">
                    <Layers className="h-3 w-3 text-blue-600" aria-hidden="true" />
                    {isZh ? `${pair.overlapCount} 款重叠` : `${pair.overlapCount} shared`}
                  </Badge>
                )}
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
