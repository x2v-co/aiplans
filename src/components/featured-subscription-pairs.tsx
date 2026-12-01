import Link from 'next/link';
import { ArrowRight, Award, Scale } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { SubscriptionComparisonPair } from '@/lib/compare-plan-pairs';
import { formatPrice, type CurrencyCode } from '@/lib/currency';

export function FeaturedSubscriptionPairs({
  locale,
  pairs,
  className = '',
}: {
  locale: string;
  pairs: readonly SubscriptionComparisonPair[];
  className?: string;
}) {
  if (pairs.length === 0) return null;
  const isZh = locale === 'zh';

  return (
    <section
      className={`mt-12 rounded-xl border bg-white p-6 dark:bg-zinc-900 ${className}`.trim()}
      aria-labelledby="featured-subscription-pairs-heading"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="featured-subscription-pairs-heading" className="flex items-center gap-2 text-xl font-bold">
            <Scale className="h-5 w-5 text-blue-600" aria-hidden="true" />
            {isZh ? '热门 AI 订阅套餐 A vs B 对比' : 'Popular AI subscription A vs B comparisons'}
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            {isZh
              ? '直达高关注订阅套餐横向对比：月费/年付差价、主力模型、中国大陆支付可用性与 quota-bench 实测月费倍数。'
              : 'Head-to-head breakdowns covering monthly & annual pricing, included models, regional access, and Quota-Bench measured fee multiples.'}
          </p>
        </div>
        <Link
          href={`/${locale}/quota-bench`}
          className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:underline"
        >
          {isZh ? '查看实测月费倍数榜' : 'Quota-Bench leaderboard'}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {pairs.slice(0, 12).map((pair) => {
          const priceA = pair.planA.price != null
            ? formatPrice(Number(pair.planA.price), (pair.planA.currency || 'USD') as CurrencyCode, locale)
            : null;
          const priceB = pair.planB.price != null
            ? formatPrice(Number(pair.planB.price), (pair.planB.currency || 'USD') as CurrencyCode, locale)
            : null;
          return (
            <Link
              key={pair.pairSlug}
              href={`/${locale}/compare/subscriptions/${pair.pairSlug}`}
              className="group flex flex-col justify-between rounded-lg border border-zinc-200/90 bg-zinc-50/50 p-3.5 transition-colors hover:border-blue-400 hover:bg-blue-50/40 dark:border-zinc-800 dark:bg-zinc-950/60 dark:hover:border-blue-700"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-semibold text-zinc-900 group-hover:text-blue-600 dark:text-zinc-100 dark:group-hover:text-blue-400">
                  {pair.planA.name} vs {pair.planB.name}
                </span>
                <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400 group-hover:text-blue-600" aria-hidden="true" />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                <span>
                  {priceA && priceB ? `${priceA} vs ${priceB}` : `${pair.planA.provider?.name ?? ''} vs ${pair.planB.provider?.name ?? ''}`}
                </span>
                {pair.hasQuotaBench && (
                  <Badge variant="secondary" className="gap-1 px-1.5 py-0 text-[10px]">
                    <Award className="h-3 w-3 text-blue-600" aria-hidden="true" />
                    Quota-Bench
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
