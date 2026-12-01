import { ImageResponse } from 'next/og';
import { getCalculatorScenario } from '@/lib/calculator-scenarios';
import { ogTemplate, OG_SIZE, OG_CONTENT_TYPE } from '@/lib/og-template';
import { decodeSlugParam } from '@/lib/route-params';
import type { Locale } from '@/lib/seo';

export const alt = 'AI API Scenario Cost Calculator — aiplans.dev';
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const revalidate = 300;

function truncateLabel(value: string, maxLen: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= maxLen) return trimmed;
  return `${trimmed.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

function compactNum(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}K`;
  return String(value);
}

export default async function Image({
  params,
}: {
  params: Promise<{ locale: string; scenario: string }>;
}) {
  const { locale: rawLocale, scenario: rawScenario } = await params;
  const locale: Locale = rawLocale === 'zh' ? 'zh' : 'en';
  const isZh = locale === 'zh';
  const decoded = decodeSlugParam(rawScenario);
  const scenario = getCalculatorScenario(decoded);

  if (!scenario) {
    return new ImageResponse(
      ogTemplate({
        kicker: isZh ? '场景成本计算器' : 'Scenario Calculator',
        title: isZh ? 'AI API 场景成本估算' : 'AI API Scenario Cost Calculator',
        subtitle: isZh ? '按真实业务负载估算月度 Token 费用' : 'Estimate monthly token costs by workload preset',
        accent: '#2563eb',
        locale,
      }),
      size,
    );
  }

  const { defaults } = scenario;
  const stats = [
    {
      label: isZh ? '日请求量' : 'Requests / day',
      value: compactNum(defaults.requestsPerDay),
    },
    {
      label: isZh ? '输入 / 输出' : 'In / Out tokens',
      value: `${compactNum(defaults.avgInputTokens)} / ${compactNum(defaults.avgOutputTokens)}`,
    },
    defaults.chinaOnly
      ? {
          label: isZh ? '渠道范围' : 'Channels',
          value: isZh ? '中国大陆直连' : 'China Direct',
        }
      : defaults.batchRate > 0
        ? {
            label: isZh ? 'Batch 比例' : 'Batch share',
            value: `${defaults.batchRate}%`,
          }
        : {
            label: isZh ? '缓存命中率' : 'Cache hit',
            value: `${defaults.cacheHitRate}%`,
          },
  ];

  return new ImageResponse(
    ogTemplate({
      kicker: isZh ? '场景成本预设' : 'Workload Preset',
      title: truncateLabel(scenario.h1[locale], 52),
      subtitle: truncateLabel(scenario.assumptionsNote[locale], 80),
      stats,
      accent: scenario.strongToolkitFun ? '#0284c7' : '#2563eb',
      locale,
    }),
    size,
  );
}
