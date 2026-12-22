import type { AiCatalogItem } from './ai-vertical-catalog';
import { catalogBillingUnit } from './catalog-billing-unit';

export type VideoSort = 'default' | 'asc' | 'desc';
export type VideoQuote = NonNullable<AiCatalogItem['videoOutputPrices']>[number];

function validPrice(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

// Catalog validity windows use inclusive calendar dates. Use UTC on every server.
export function rateIsCurrent(rate: { validFrom?: string | null; validThrough?: string | null }, today: string) {
  const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
  return (rate.validFrom == null || (validDate(rate.validFrom) && rate.validFrom <= today))
    && (rate.validThrough == null || (validDate(rate.validThrough) && today <= rate.validThrough));
}

export function isRetiredVideo(item: AiCatalogItem, today: string): boolean {
  return item.kind === 'video-model' && (item.status === 'discontinued' || (item.shutdownDate != null && item.shutdownDate <= today));
}

export function videoOutputQuote(item: AiCatalogItem, today = new Date().toISOString().slice(0, 10)): VideoQuote | null {
  const currency = item.currency?.trim().toUpperCase();
  if (item.kind !== 'video-model' || item.priceStatus !== 'priced' || !currency) return null;
  if (isRetiredVideo(item, today)) return null;
  if (item.videoOutputPrices?.length) return item.videoOutputPrices.length === 1 ? { ...item.videoOutputPrices[0] } : null;
  const rates = item.usageRates ?? [];
  const videoRates = rates.filter(r => r.priceKind === 'video_output_tokens' && r.unit === 'per_1m_tokens');
  const prices = videoRates.filter(r => rateIsCurrent(r, today))
    .map(r => r.price).filter(validPrice);
  // Never promote an input or text-only rate to a video price.
  if (!prices.length) {
    if (rates.length || catalogBillingUnit(item) !== 'per_1m_tokens'
        || !item.outputModalities?.includes('video') || !validPrice(item.pricePerUnit)) return null;
    prices.push(item.pricePerUnit);
  }
  const low = Math.min(...prices);
  // An undated headline range may include a past or future tier.
  const dated = videoRates.some(r => r.validFrom != null || r.validThrough != null);
  if (!dated && item.pricePerUnit === low && validPrice(item.pricePerUnitHigh)) prices.push(item.pricePerUnitHigh);
  const high = Math.max(...prices);
  return { currency, low, high: high > low ? high : undefined };
}

export function expandVideoRows<T>(rows: { id: string; content: T; quote: VideoQuote | null;
  variants?: { content: T; quote: VideoQuote }[] }[], sort: VideoSort) {
  if (sort === 'default') return rows;
  return sortVideoRows(rows.flatMap(row => row.variants
    ? row.variants.map(v => ({ ...v, id: row.id + ':' + v.quote.currency }))
    : [row]), sort);
}

export function sortVideoRows<T extends { quote: VideoQuote | null }>(rows: T[], sort: VideoSort): T[] {
  if (sort === 'default') return rows;
  return [...rows].sort(({ quote: a }, { quote: b }) => {
    if (!a || !b) return Number(!a) - Number(!b);
    return a.currency.localeCompare(b.currency, 'en') || (sort === 'asc' ? a.low - b.low : b.low - a.low);
  });
}

export function videoPriceForDisplay(item: AiCatalogItem, quote: VideoQuote | null): AiCatalogItem {
  if (item.kind !== 'video-model') return item;
  if (quote) return {
    ...item, videoOutputPrices: undefined, pricePerUnit: quote.low, pricePerUnitHigh: quote.high,
    billingUnit: 'per_1m_tokens', currency: quote.currency,
  };
  if (item.priceStatus === 'priced' && catalogBillingUnit(item) === 'per_1m_tokens') {
    return { ...item, priceStatus: 'needs-verification', pricePerUnit: null, pricePerUnitHigh: undefined };
  }
  return item;
}
