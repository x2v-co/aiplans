import type { AiCatalogItem } from './ai-vertical-catalog';
import { catalogBillingUnit } from './catalog-billing-unit';

export type VideoSort = 'default' | 'asc' | 'desc';
export type VideoQuote = { currency: string; low: number; high?: number };

function validPrice(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function videoOutputQuote(item: AiCatalogItem): VideoQuote | null {
  const currency = item.currency?.trim().toUpperCase();
  if (item.kind !== 'video-model' || item.priceStatus !== 'priced' || !currency) return null;
  const rates = item.usageRates ?? [];
  const prices = rates.filter(r => r.priceKind === 'video_output_tokens' && r.unit === 'per_1m_tokens')
    .map(r => r.price).filter(validPrice);
  // Never promote an input or text-only rate to a video price.
  if (!prices.length) {
    if (rates.length || catalogBillingUnit(item) !== 'per_1m_tokens'
        || !item.outputModalities?.includes('video') || !validPrice(item.pricePerUnit)) return null;
    prices.push(item.pricePerUnit);
  }
  const low = Math.min(...prices);
  if (item.pricePerUnit === low && validPrice(item.pricePerUnitHigh)) prices.push(item.pricePerUnitHigh);
  const high = Math.max(...prices);
  return { currency, low, high: high > low ? high : undefined };
}

export function sortVideoRows<T extends { quote: VideoQuote | null }>(rows: T[], sort: VideoSort): T[] {
  if (sort === 'default') return rows;
  return [...rows].sort(({ quote: a }, { quote: b }) => {
    if (!a || !b) return Number(!a) - Number(!b);
    return a.currency.localeCompare(b.currency, 'en') || (sort === 'asc' ? a.low - b.low : b.low - a.low);
  });
}
