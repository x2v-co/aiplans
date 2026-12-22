import { ImageResponse } from 'next/og';
import { ogTemplate, OG_SIZE, OG_CONTENT_TYPE } from '@/lib/og-template';
import {
  feeMultiple,
  QUOTA_LEADER_ROWS,
  QUOTA_LEADERBOARD_UPDATED_AT,
} from '@/lib/quota-leaderboard';

export const alt = 'Subscription Quota Leaderboard (Quota-Bench) — aiplans.dev';
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const revalidate = 300;

function formatRowRange(prefix: string): string {
  const multiples = QUOTA_LEADER_ROWS
    .filter((row) => row.window === 'month' && row.id.startsWith(prefix))
    .map((row) => feeMultiple(row))
    .filter((m): m is { low: number; mid: number; high: number } => m !== null);
  if (multiples.length === 0) return '—';
  const low = Math.round(Math.min(...multiples.map((m) => m.low)));
  const high = Math.round(Math.max(...multiples.map((m) => m.high)));
  const mid = Math.round(multiples.reduce((sum, m) => sum + m.mid, 0) / multiples.length);
  return multiples.length > 1 && low !== high ? `≈ ${low}–${high}×` : `≈ ${mid}×`;
}

export default async function Image({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const isZh = locale === 'zh';
  const claudeMultiple = formatRowRange('claude-pro-month-');
  const xUltraMultiple = formatRowRange('x-ultra-month');

  return new ImageResponse(
    ogTemplate({
      kicker: isZh ? 'Quota-Bench 实测榜' : 'Quota-Bench Leaderboard',
      title: isZh ? '订阅额度排行：月费倍数实测' : 'Subscription Quota Leaderboard',
      subtitle: isZh
        ? 'Claude Pro、X Ultra、Codex Pro 200、Google AI Ultra 5x 与火山方舟 Pro 实测 API 折合价值对比'
        : 'Measured API value per dollar across Claude Pro, X Ultra, Codex Pro 200, Google AI Ultra 5x & Volcengine Pro',
      stats: isZh
        ? [
            { label: 'Claude Pro ($20)', value: claudeMultiple },
            { label: 'X Ultra ($200)', value: xUltraMultiple },
            { label: '更新日期', value: QUOTA_LEADERBOARD_UPDATED_AT },
          ]
        : [
            { label: 'Claude Pro ($20)', value: claudeMultiple },
            { label: 'X Ultra ($200)', value: xUltraMultiple },
            { label: 'Updated', value: QUOTA_LEADERBOARD_UPDATED_AT },
          ],
      accent: '#059669',
      locale: isZh ? 'zh' : 'en',
    }),
    size,
  );
}
