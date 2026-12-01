import { ImageResponse } from 'next/og';
import { ogTemplate, OG_SIZE, OG_CONTENT_TYPE } from '@/lib/og-template';

export const alt = 'AI API Cost Calculator — aiplans.dev';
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

  return new ImageResponse(
    ogTemplate({
      kicker: isZh ? 'API 成本计算器' : 'API Cost Calculator',
      title: isZh ? 'AI API 月成本计算器' : 'AI API Monthly Cost Calculator',
      subtitle: isZh
        ? '按请求量、输入输出 Token、缓存命中与 Batch 比例，跨渠道估算月度推理账单'
        : 'Estimate monthly LLM bills by volume, input/output tokens, prompt caching & batch rates',
      stats: isZh
        ? [
            { label: '预设场景', value: '6 大负载' },
            { label: '模型同屏对比', value: '最多 4 款' },
            { label: '汇率口径', value: 'USD / CNY' },
          ]
        : [
            { label: 'Presets', value: '6 Workloads' },
            { label: 'Compare', value: 'Up to 4 Models' },
            { label: 'Currencies', value: 'USD / CNY' },
          ],
      accent: '#2563eb',
      locale: isZh ? 'zh' : 'en',
    }),
    size,
  );
}
