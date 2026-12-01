import { ImageResponse } from 'next/og';
import { ogTemplate, OG_SIZE, OG_CONTENT_TYPE } from '@/lib/og-template';

export const alt = 'AI Service Coupons & Discount Codes — aiplans.dev';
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
      kicker: isZh ? '优惠码与折扣' : 'Coupons & Discounts',
      title: isZh ? 'AI 服务优惠码与官方折扣' : 'AI Service Coupons & Promo Codes',
      subtitle: isZh
        ? '汇聚 ChatGPT、Claude、DeepSeek、云厂商 API 与编程工具的已核验优惠活动'
        : 'Verified promo codes and limited-time offers for AI APIs, subscriptions & coding tools',
      stats: isZh
        ? [
            { label: '核验机制', value: '社区 + 审计' },
            { label: '覆盖范围', value: 'API & 订阅' },
            { label: '使用方式', value: '一键复制' },
          ]
        : [
            { label: 'Verification', value: 'Audited' },
            { label: 'Coverage', value: 'API & Plans' },
            { label: 'Access', value: 'One-click Copy' },
          ],
      accent: '#d97706',
      locale: isZh ? 'zh' : 'en',
    }),
    size,
  );
}
