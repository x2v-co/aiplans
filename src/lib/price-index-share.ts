import type { PriceIndexSnapshot } from './api-price-index';
import { formatPrice, type CurrencyCode } from './currency';
import { SITE_URL, type Locale } from './seo';

export interface PriceIndexOgPayload {
  kicker: string;
  title: string;
  subtitle: string;
  stats: Array<{ label: string; value: string }>;
}

export function truncateOgText(value: string, maxLen: number): string {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (trimmed.length <= maxLen) return trimmed;
  return `${trimmed.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

function formatMonthLabel(verifiedAt: Date | string | null | undefined, locale: Locale): string | null {
  if (!verifiedAt) return null;
  const dt = new Date(verifiedAt);
  if (!Number.isFinite(dt.getTime())) return null;
  if (locale === 'zh') {
    const parts = new Intl.DateTimeFormat('zh-CN', {
      year: 'numeric',
      month: 'numeric',
      timeZone: 'Asia/Singapore',
    }).formatToParts(dt);
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    return year && month ? `${year}年${month}月` : null;
  }
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    timeZone: 'Asia/Singapore',
  }).format(dt);
}

function formatCompactUsd(value: number): string {
  if (value > 0 && value < 0.01) return `$${value.toFixed(4)}`;
  return `$${value.toFixed(2)}`;
}

function formatSharePrice(value: number, currency: CurrencyCode, locale: Locale): string {
  if (value > 0 && value < 0.01) {
    return new Intl.NumberFormat(locale === 'zh' ? 'zh-CN' : 'en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 4,
      maximumFractionDigits: 4,
    }).format(value);
  }
  return formatPrice(value, currency, locale);
}

function findLargestPriceDrop(snapshot: PriceIndexSnapshot) {
  const drops = snapshot.recentChanges.filter(
    (item) => item.changePercent != null && Number.isFinite(item.changePercent) && item.changePercent < 0,
  );
  if (drops.length === 0) return null;
  return drops.sort((a, b) => (a.changePercent ?? 0) - (b.changePercent ?? 0))[0];
}

/**
 * Build strictly truncated OG card fields for `/[locale]/reports/api-price-index/opengraph-image`.
 * Safely degrades to generic copy when DB snapshot is null or empty.
 */
export function buildPriceIndexOgPayload(
  snapshot: PriceIndexSnapshot | null,
  locale: Locale,
): PriceIndexOgPayload {
  const isZh = locale === 'zh';

  if (!snapshot || snapshot.modelCount <= 0) {
    return {
      kicker: truncateOgText(isZh ? '月度市场报告' : 'Monthly Market Report', 28),
      title: truncateOgText(isZh ? 'AI API 价格指数' : 'AI API Price Index', 50),
      subtitle: truncateOgText(
        isZh
          ? '跨官方、云平台与聚合渠道追踪 LLM Token 实时价格与降价趋势'
          : 'Live LLM token prices, cheapest paid routes & recent price drops',
        70,
      ),
      stats: isZh
        ? [
            { label: '覆盖供应商', value: '多渠道' },
            { label: '追踪模型', value: '持续更新' },
            { label: '数据口径', value: '可核验' },
          ]
        : [
            { label: 'Providers', value: 'Multi-channel' },
            { label: 'Models', value: 'Live' },
            { label: 'Data', value: 'Auditable' },
          ],
    };
  }

  const monthLabel = formatMonthLabel(snapshot.verifiedAt, locale);
  const cheapest = snapshot.cheapestPaidModels[0] ?? null;
  const biggestDrop = findLargestPriceDrop(snapshot);

  let subtitle: string;
  if (biggestDrop && cheapest) {
    const dropPct = `${biggestDrop.changePercent!.toFixed(0)}%`;
    const dropModel = truncateOgText(biggestDrop.modelName, 22);
    subtitle = isZh
      ? `近期降价：${dropModel} ${dropPct} · 最低付费输入 ${formatCompactUsd(cheapest.inputUsd)}/1M`
      : `Price cut: ${dropModel} ${dropPct} · Lowest paid ${formatCompactUsd(cheapest.inputUsd)}/1M`;
  } else if (biggestDrop) {
    const dropPct = `${biggestDrop.changePercent!.toFixed(0)}%`;
    const dropModel = truncateOgText(biggestDrop.modelName, 26);
    const dropProvider = truncateOgText(biggestDrop.providerName, 16);
    subtitle = isZh
      ? `近期降价亮点：${dropModel}（${dropProvider}）${dropPct}`
      : `Notable cut: ${dropModel} on ${dropProvider} (${dropPct})`;
  } else if (cheapest) {
    const cheapModel = truncateOgText(cheapest.modelName, 24);
    const cheapProvider = truncateOgText(cheapest.providerName, 16);
    subtitle = isZh
      ? `最低付费输入：${cheapModel} ${formatCompactUsd(cheapest.inputUsd)}/1M（${cheapProvider}）`
      : `Lowest paid input: ${cheapModel} at ${formatCompactUsd(cheapest.inputUsd)}/1M (${cheapProvider})`;
  } else {
    subtitle = isZh
      ? '跨官方、云厂商与聚合渠道实时追踪 LLM API Token 报价'
      : 'Live LLM API token pricing across official, cloud & aggregator channels';
  }

  const title = monthLabel
    ? (isZh ? `AI API 价格指数 · ${monthLabel}` : `AI API Price Index · ${monthLabel}`)
    : (isZh ? 'AI API 价格指数' : 'AI API Price Index');

  return {
    kicker: truncateOgText(isZh ? '市场数据报告' : 'Market Data Report', 28),
    title: truncateOgText(title, 50),
    subtitle: truncateOgText(subtitle, 70),
    stats: isZh
      ? [
          { label: '覆盖供应商', value: snapshot.providerCount.toLocaleString('zh-CN') },
          { label: '追踪模型', value: snapshot.modelCount.toLocaleString('zh-CN') },
          { label: '渠道报价', value: snapshot.channelCount.toLocaleString('zh-CN') },
        ]
      : [
          { label: 'Providers', value: snapshot.providerCount.toLocaleString('en-US') },
          { label: 'Models', value: snapshot.modelCount.toLocaleString('en-US') },
          { label: 'Channels', value: snapshot.channelCount.toLocaleString('en-US') },
        ],
  };
}

/**
 * Build a concise, factual Markdown summary with attribution link back to
 * `https://aiplans.dev/[locale]/reports/api-price-index` for V2EX / GitHub / blogs / newsletters.
 */
export function buildPriceIndexMarkdownSummary(
  snapshot: PriceIndexSnapshot,
  locale: Locale,
): string {
  const isZh = locale === 'zh';
  const reportUrl = `${SITE_URL}/${locale}/reports/api-price-index`;
  const monthLabel = formatMonthLabel(snapshot.verifiedAt, locale);
  const topCheapest = snapshot.cheapestPaidModels.slice(0, 3);
  const biggestDrop = findLargestPriceDrop(snapshot);

  const lines: string[] = [];

  if (isZh) {
    lines.push(`### AI API 价格指数${monthLabel ? `（${monthLabel}）` : ''} — aiplans.dev`);
    lines.push('');
    lines.push(
      `- **实时覆盖**：${snapshot.providerCount.toLocaleString('zh-CN')} 家供应商 · ${snapshot.modelCount.toLocaleString('zh-CN')} 款模型 · ${snapshot.channelCount.toLocaleString('zh-CN')} 条可用渠道报价`,
    );
    if (topCheapest.length > 0) {
      const formattedTop = topCheapest
        .map(
          (item) =>
            `${item.modelName}（${item.providerName}，${formatSharePrice(item.inputPrice, item.currency, 'zh')}/1M 输入）`,
        )
        .join('、');
      lines.push(`- **最低付费输入参考**：${formattedTop}`);
    }
    if (biggestDrop) {
      lines.push(
        `- **近期降价亮点**：${biggestDrop.modelName}（${biggestDrop.providerName}）输入价变动 ${biggestDrop.changePercent!.toFixed(1)}%`,
      );
    }
    lines.push(`- **完整榜单与数据源**：[AI API 价格指数 — aiplans.dev](${reportUrl})`);
  } else {
    lines.push(`### AI API Price Index${monthLabel ? ` (${monthLabel})` : ''} — aiplans.dev`);
    lines.push('');
    lines.push(
      `- **Live coverage**: ${snapshot.providerCount.toLocaleString('en-US')} providers · ${snapshot.modelCount.toLocaleString('en-US')} priced models · ${snapshot.channelCount.toLocaleString('en-US')} available channels`,
    );
    if (topCheapest.length > 0) {
      const formattedTop = topCheapest
        .map(
          (item) =>
            `${item.modelName} on ${item.providerName} (${formatSharePrice(item.inputPrice, item.currency, 'en')}/1M in)`,
        )
        .join('; ');
      lines.push(`- **Lowest paid input routes**: ${formattedTop}`);
    }
    if (biggestDrop) {
      lines.push(
        `- **Notable recent drop**: ${biggestDrop.modelName} on ${biggestDrop.providerName} (${biggestDrop.changePercent!.toFixed(1)}%)`,
      );
    }
    lines.push(`- **Full index & live comparison**: [AI API Price Index — aiplans.dev](${reportUrl})`);
  }

  return lines.join('\n');
}

/** Build a prefilled X / Twitter web intent URL with factual index stats and canonical URL. */
export function buildPriceIndexShareIntentUrl(
  snapshot: PriceIndexSnapshot,
  locale: Locale,
): string {
  const isZh = locale === 'zh';
  const reportUrl = `${SITE_URL}/${locale}/reports/api-price-index`;
  const monthLabel = formatMonthLabel(snapshot.verifiedAt, locale);
  const biggestDrop = findLargestPriceDrop(snapshot);
  const cheapest = snapshot.cheapestPaidModels[0] ?? null;

  let text: string;
  if (isZh) {
    const highlight = biggestDrop
      ? `近期降价亮点：${biggestDrop.modelName} ${biggestDrop.changePercent!.toFixed(0)}%。`
      : cheapest
        ? `最低付费输入低至 ${formatCompactUsd(cheapest.inputUsd)}/1M（${cheapest.modelName}）。`
        : '';
    text = `${monthLabel ? `${monthLabel} ` : ''}AI API 价格指数（aiplans.dev）：追踪 ${snapshot.providerCount} 家供应商、${snapshot.modelCount} 款模型、${snapshot.channelCount} 条渠道报价。${highlight}`;
  } else {
    const highlight = biggestDrop
      ? ` Notable drop: ${biggestDrop.modelName} (${biggestDrop.changePercent!.toFixed(0)}%).`
      : cheapest
        ? ` Lowest paid input starts at ${formatCompactUsd(cheapest.inputUsd)}/1M (${cheapest.modelName}).`
        : '';
    text = `${monthLabel ? `${monthLabel} ` : ''}AI API Price Index by aiplans.dev: ${snapshot.providerCount} providers, ${snapshot.modelCount} models, and ${snapshot.channelCount} live channels.${highlight}`;
  }

  const intent = new URL('https://x.com/intent/tweet');
  intent.searchParams.set('text', text.trim());
  intent.searchParams.set('url', reportUrl);
  return intent.toString();
}
