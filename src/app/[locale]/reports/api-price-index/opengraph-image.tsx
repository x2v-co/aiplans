import { ImageResponse } from 'next/og';
import { getPriceIndexSnapshot } from '@/lib/api-price-index';
import { OG_CONTENT_TYPE, OG_SIZE, ogTemplate } from '@/lib/og-template';
import { buildPriceIndexOgPayload } from '@/lib/price-index-share';
import type { Locale } from '@/lib/seo';

export const alt = 'AI API Price Index — aiplans.dev';
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const revalidate = 300;

export default async function Image({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = rawLocale === 'zh' ? 'zh' : 'en';

  const snapshot = process.env.DATABASE_URL
    ? await getPriceIndexSnapshot().catch(() => null)
    : null;

  const payload = buildPriceIndexOgPayload(snapshot, locale);

  return new ImageResponse(
    ogTemplate({
      kicker: payload.kicker,
      title: payload.title,
      subtitle: payload.subtitle,
      stats: payload.stats,
      accent: '#0f766e',
      locale,
    }),
    size,
  );
}
