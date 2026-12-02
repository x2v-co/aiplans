import { ImageResponse } from 'next/og';
import {
  buildProviderCatalog,
  buildProviderPairComparison,
  parseProviderPairSlug,
} from '@/lib/compare-provider-pairs';
import { getGroupedProducts } from '@/lib/grouped-products';
import { OG_CONTENT_TYPE, OG_SIZE, ogTemplate } from '@/lib/og-template';
import { decodeSlugParam } from '@/lib/route-params';
import type { Locale } from '@/lib/seo';

export const alt = 'API Provider Comparison — aiplans.dev';
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const revalidate = 300;

function formatChipUsd(value: number | null): string {
  if (value == null) return '—';
  if (value > 0 && value < 0.01) return `$${value.toFixed(4)}`;
  return `$${value.toFixed(2)}`;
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
    if (process.env.DATABASE_URL) {
      const products = await getGroupedProducts('llm');
      const catalog = buildProviderCatalog(products);
      const parsed = parseProviderPairSlug(decoded, new Set(catalog.keys()));
      const providerA = parsed ? catalog.get(parsed.ordered[0]) : undefined;
      const providerB = parsed ? catalog.get(parsed.ordered[1]) : undefined;

      if (providerA && providerB) {
        const comparison = buildProviderPairComparison(providerA, providerB, locale);
        const { sideA, sideB, overlapSummary } = comparison;

        const stats: { label: string; value: string }[] = [
          {
            label: truncateLabel(`${sideA.displayName} ${isZh ? '中位输入' : 'Median in'}`, 18),
            value: formatChipUsd(providerA.medianInputUsd),
          },
          {
            label: truncateLabel(`${sideB.displayName} ${isZh ? '中位输入' : 'Median in'}`, 18),
            value: formatChipUsd(providerB.medianInputUsd),
          },
          overlapSummary.totalOverlap > 0
            ? {
                label: isZh ? '重叠比价模型' : 'Shared Models',
                value: String(overlapSummary.totalOverlap),
              }
            : {
                label: isZh ? '收录模型数' : 'Models',
                value: `${providerA.standardModelCount} vs ${providerB.standardModelCount}`,
              },
        ];

        return new ImageResponse(
          ogTemplate({
            kicker: isZh ? 'API 渠道对比' : 'Provider Comparison',
            title: truncateLabel(`${sideA.displayName} vs ${sideB.displayName}`, 50),
            subtitle: truncateLabel(comparison.verdict.headline, 70),
            stats,
            accent: '#0284c7',
            locale,
          }),
          size,
        );
      }
    }
  } catch {
    // Fall through to safe generic OG card when DB is unavailable
  }

  return new ImageResponse(
    ogTemplate({
      kicker: isZh ? 'API 渠道对比' : 'Provider Comparison',
      title: truncateLabel(decoded.replace(/-vs-/g, ' vs '), 50),
      subtitle: truncateLabel(
        isZh
          ? '重叠模型价格、中位费率、国内直连与支付方式对比'
          : 'Shared model rates, median token pricing & billing comparison',
        70,
      ),
      accent: '#0284c7',
      locale,
    }),
    size,
  );
}
