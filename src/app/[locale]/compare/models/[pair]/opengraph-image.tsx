import { ImageResponse } from 'next/og';
import { buildModelPairComparison, parseComparePairSlug } from '@/lib/compare-model-pairs';
import { getGroupedProducts } from '@/lib/grouped-products';
import { OG_CONTENT_TYPE, OG_SIZE, ogTemplate } from '@/lib/og-template';
import { decodeSlugParam } from '@/lib/route-params';
import type { Locale } from '@/lib/seo';

export const alt = 'Model API Pricing Comparison — aiplans.dev';
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const dynamic = 'force-dynamic';

function formatChipUsd(value: number | null): string {
  if (value == null) return '—';
  if (value > 0 && value < 0.01) return `$${value.toFixed(4)}`;
  if (value < 1) return `$${value.toFixed(2)}`;
  return `$${value.toFixed(2)}`;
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
    const products = await getGroupedProducts('llm');
    const bySlug = new Map(products.map((product) => [product.slug, product]));
    const parsed = parseComparePairSlug(decoded, new Set(bySlug.keys()));
    const modelA = parsed ? bySlug.get(parsed.ordered[0]) : undefined;
    const modelB = parsed ? bySlug.get(parsed.ordered[1]) : undefined;

    if (modelA && modelB) {
      const comparison = buildModelPairComparison(modelA, modelB, locale);
      const { sideA, sideB, usageTiers } = comparison;
      const tier10m = usageTiers[1];
      const stats: { label: string; value: string }[] = [
        {
          label: `${sideA.displayName} / 1M`,
          value: formatChipUsd(sideA.cheapestInputUsd),
        },
        {
          label: `${sideB.displayName} / 1M`,
          value: formatChipUsd(sideB.cheapestInputUsd),
        },
      ];

      if (tier10m.cheapestDiffPct != null && tier10m.cheapestDiffPct > 0 && tier10m.cheapestWinner && tier10m.cheapestWinner !== 'tie') {
        const winner = tier10m.cheapestWinner === 'a' ? sideA.displayName : sideB.displayName;
        stats.push({
          label: isZh ? '10M 月费更低' : 'Lower @ 10M/mo',
          value: `${winner} -${tier10m.cheapestDiffPct}%`,
        });
      } else {
        stats.push({
          label: isZh ? '收录渠道' : 'Channels',
          value: String(sideA.channelCount + sideB.channelCount),
        });
      }

      return new ImageResponse(
        ogTemplate({
          kicker: isZh ? '模型 API 对比' : 'Model Comparison',
          title: `${sideA.displayName} vs ${sideB.displayName}`,
          subtitle: comparison.verdict.headline,
          stats,
          accent: '#2563eb',
          locale,
        }),
        size,
      );
    }
  } catch {
    // Fall through to generic OG card when DB is unavailable
  }

  return new ImageResponse(
    ogTemplate({
      kicker: isZh ? '模型 API 对比' : 'Model Comparison',
      title: decoded.replace(/-vs-/g, ' vs '),
      subtitle: isZh ? '多渠道 API 价格、月费与基准对比' : 'Multi-channel API pricing, monthly cost & benchmarks',
      locale,
    }),
    size,
  );
}
