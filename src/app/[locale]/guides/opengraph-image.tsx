import { ImageResponse } from 'next/og';
import { ogTemplate, OG_SIZE, OG_CONTENT_TYPE } from '@/lib/og-template';
import { PRICING_GUIDE_SLUGS } from '@/lib/pricing-guides';

export const alt = 'AI API Pricing Guides & Research — aiplans.dev';
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const revalidate = 300;

export default async function Image({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const isZh = locale === 'zh';
  const guideCount = PRICING_GUIDE_SLUGS.length;

  return new ImageResponse(
    ogTemplate({
      kicker: isZh ? '价格研究与指南' : 'Pricing Guides',
      title: isZh ? 'AI API 价格研究与选型指南' : 'AI Pricing Guides & Research',
      subtitle: isZh
        ? '实测额度报告、中国大陆直连渠道、文档降本与模型选型实战手册'
        : 'Quota benchmarks, China direct API channels, token cost optimization & plan breakdowns',
      stats: isZh
        ? [
            { label: '深度指南', value: `${guideCount} 篇` },
            { label: '数据口径', value: '官方可核验' },
            { label: '更新频率', value: '持续审计' },
          ]
        : [
            { label: 'Guides', value: `${guideCount} Reports` },
            { label: 'Sources', value: 'Auditable' },
            { label: 'Updates', value: 'Continuous' },
          ],
      accent: '#0f766e',
      locale: isZh ? 'zh' : 'en',
    }),
    size,
  );
}
