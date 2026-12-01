import { ImageResponse } from 'next/og';
import { ogTemplate, OG_SIZE, OG_CONTENT_TYPE } from '@/lib/og-template';
import { QUOTA_LEADERBOARD_UPDATED_AT } from '@/lib/quota-leaderboard';

export const alt = 'Subscription Quota Leaderboard (Quota-Bench) — aiplans.dev';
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
      kicker: isZh ? 'Quota-Bench 实测榜' : 'Quota-Bench Leaderboard',
      title: isZh ? '订阅额度排行：月费倍数实测' : 'Subscription Quota Leaderboard',
      subtitle: isZh
        ? 'Claude Pro、X Ultra、Codex Pro 200 与火山方舟 Pro 实测 API 折合价值对比'
        : 'Measured API value per dollar across Claude Pro, X Ultra, Codex Pro 200 & Volcengine Pro',
      stats: isZh
        ? [
            { label: 'Claude Pro ($20)', value: '≈ 42–70×' },
            { label: 'X Ultra ($200)', value: '≈ 33×' },
            { label: '更新日期', value: QUOTA_LEADERBOARD_UPDATED_AT },
          ]
        : [
            { label: 'Claude Pro ($20)', value: '≈ 42–70×' },
            { label: 'X Ultra ($200)', value: '≈ 33×' },
            { label: 'Updated', value: QUOTA_LEADERBOARD_UPDATED_AT },
          ],
      accent: '#059669',
      locale: isZh ? 'zh' : 'en',
    }),
    size,
  );
}
