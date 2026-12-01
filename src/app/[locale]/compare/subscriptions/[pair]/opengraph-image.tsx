import { ImageResponse } from 'next/og';
import {
  buildPlanPairComparison,
  parseSubscriptionPairSlug,
} from '@/lib/compare-plan-pairs';
import { formatPrice } from '@/lib/currency';
import { OG_CONTENT_TYPE, OG_SIZE, ogTemplate } from '@/lib/og-template';
import { getPlans } from '@/lib/plans';
import { decodeSlugParam } from '@/lib/route-params';
import type { Locale } from '@/lib/seo';

export const alt = 'AI Subscription Plan Comparison — aiplans.dev';
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const revalidate = 300;

function fmtMultipleChip(low: number, high: number, mid: number): string {
  const f = (n: number) => (n >= 10 ? `${Math.round(n)}×` : `${n.toFixed(1)}×`);
  return Math.round(low) === Math.round(high) ? `≈ ${f(mid)}` : `≈ ${f(low)}–${f(high)}`;
}

function truncateLabel(value: string, maxLen: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= maxLen) return trimmed;
  return `${trimmed.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

export default async function Image({
  params,
}: {
  params: Promise<{ locale: string; pair: string }>;
}) {
  const { locale: rawLocale, pair: rawPair } = await params;
  const locale: Locale = rawLocale === 'zh' ? 'zh' : 'en';
  const isZh = locale === 'zh';
  const decoded = decodeSlugParam(rawPair);

  try {
    // OG card renders prices & quota-bench multiples only; skip model joins.
    const plans = await getPlans({ includeModels: false });
    const bySlug = new Map(plans.map((plan) => [plan.slug, plan]));
    const parsed = parseSubscriptionPairSlug(decoded, new Set(bySlug.keys()));
    const planA = parsed ? bySlug.get(parsed.ordered[0]) : undefined;
    const planB = parsed ? bySlug.get(parsed.ordered[1]) : undefined;

    if (planA && planB) {
      const comparison = buildPlanPairComparison(planA, planB, locale, { allPlans: plans });
      const { sideA, sideB } = comparison;
      const stats: { label: string; value: string }[] = [
        {
          label: truncateLabel(sideA.displayName, 20),
          value: sideA.monthlyPriceNative != null
            ? `${formatPrice(sideA.monthlyPriceNative, sideA.currency, locale)}/mo`
            : '—',
        },
        {
          label: truncateLabel(sideB.displayName, 20),
          value: sideB.monthlyPriceNative != null
            ? `${formatPrice(sideB.monthlyPriceNative, sideB.currency, locale)}/mo`
            : '—',
        },
      ];

      if (sideA.quotaBench && sideB.quotaBench) {
        stats.push({
          label: isZh ? '实测倍数对比' : 'Quota-Bench',
          value: `${Math.round(sideA.quotaBench.monthlyMultipleMid)}× vs ${Math.round(sideB.quotaBench.monthlyMultipleMid)}×`,
        });
      } else if (sideA.quotaBench) {
        stats.push({
          label: `${truncateLabel(sideA.displayName, 14)} Bench`,
          value: fmtMultipleChip(
            sideA.quotaBench.monthlyMultipleLow,
            sideA.quotaBench.monthlyMultipleHigh,
            sideA.quotaBench.monthlyMultipleMid,
          ),
        });
      } else if (sideB.quotaBench) {
        stats.push({
          label: `${truncateLabel(sideB.displayName, 14)} Bench`,
          value: fmtMultipleChip(
            sideB.quotaBench.monthlyMultipleLow,
            sideB.quotaBench.monthlyMultipleHigh,
            sideB.quotaBench.monthlyMultipleMid,
          ),
        });
      } else if (comparison.monthlyDiff.savingsPct != null && comparison.monthlyDiff.savingsPct > 0) {
        const winner = comparison.monthlyDiff.cheaper === 'a' ? sideA.displayName : sideB.displayName;
        stats.push({
          label: `${truncateLabel(winner, 16)} ${isZh ? '月费更低' : 'lower'}`,
          value: `-${comparison.monthlyDiff.savingsPct}%`,
        });
      }

      return new ImageResponse(
        ogTemplate({
          kicker: isZh ? '订阅套餐对比' : 'Subscription Comparison',
          title: truncateLabel(`${sideA.displayName} vs ${sideB.displayName}`, 52),
          subtitle: truncateLabel(comparison.verdict.headline, 72),
          stats,
          accent: '#4f46e5',
          locale,
        }),
        size,
      );
    }
  } catch {
    // Fall back to generic card when DB is unavailable
  }

  return new ImageResponse(
    ogTemplate({
      kicker: isZh ? '订阅套餐对比' : 'Subscription Comparison',
      title: truncateLabel(decoded.replace(/-vs-/g, ' vs '), 52),
      subtitle: isZh
        ? '月费差价、quota-bench 实测月费倍数与主力模型对比'
        : 'Monthly price, Quota-Bench fee multiples & included models',
      accent: '#4f46e5',
      locale,
    }),
    size,
  );
}
