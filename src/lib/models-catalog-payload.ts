import { getCheapestChannel, getCheapestOfficialChannel, usd } from './channel-price-utils';
import { formatPrice, type CurrencyCode } from './currency';
import type { GroupedProduct } from './grouped-products';
import { modelHasLimitedTimeOffer } from './limited-time-offer';
import { formatModelName } from './model-names';
import { getProviderLogoSrc } from './provider-branding';

/**
 * Compact RSC wire payload for `/[locale]/models`.
 *
 * Passing ~430 full `<Link><Card>...</Card></Link>` React element trees across
 * the layout's client wrapper serialized every card's 18-node virtual DOM twice
 * (1.29 MB HTML + 1.93 MB RSC flight scripts = 3.24 MB). Deduplicating provider
 * metadata and sending only pre-formatted scalar fields reduces RSC flight data
 * for the grid to <80 KB while keeping full SSR HTML links for search crawlers.
 */

export const MODEL_FLAG_GLOBAL = 1;
export const MODEL_FLAG_CHINA = 2;
export const MODEL_FLAG_PROMO = 4;

export interface ModelCatalogProviderWire {
  n: string;
  l?: string;
}

export interface ModelCatalogItemWire {
  /** Model slug. */
  s: string;
  /** Formatted display name. */
  n: string;
  /** Index into `providers`, omitted when unknown. */
  p?: number;
  /** Formatted context window (e.g. `128K`, `1M`), omitted when unavailable. */
  c?: string;
  /** Available channel count. */
  ch: number;
  /** Rounded Arena ELO score, omitted when unavailable. */
  e?: number;
  /** Formatted lowest input price label, omitted when no API price exists. */
  pr?: string;
  /** Formatted savings vs official channel, omitted when none. */
  sv?: string;
  /** Bitmask of `MODEL_FLAG_*`, omitted when 0. */
  f?: number;
  /** Up to 2 clean variant tags, omitted when empty. */
  t?: string[];
  /** Optional lifecycle shutdown date (`YYYY-MM-DD`). */
  sd?: string;
  /** Optional replacement model name/slug. */
  rm?: string;
}

export interface ModelsCatalogPayload {
  providers: ModelCatalogProviderWire[];
  items: ModelCatalogItemWire[];
}

export function formatCatalogContext(ctx: number | null | undefined, locale: string): string | undefined {
  if (!ctx || ctx <= 0) return undefined;
  const numLocale = locale === 'zh' ? 'zh-CN' : 'en-US';
  if (ctx >= 1_000_000) {
    return `${(ctx / 1_000_000).toLocaleString(numLocale, { maximumFractionDigits: 1 })}M`;
  }
  return `${Math.round(ctx / 1000).toLocaleString(numLocale)}K`;
}

function lowestPriceLabel(model: GroupedProduct, locale: string): string | undefined {
  const cheapest = getCheapestChannel(model);
  if (!cheapest) return undefined;
  return `${formatPrice(cheapest.input_price_per_1m, cheapest.currency || 'USD', locale)}/1M input`;
}

function savingsLabel(model: GroupedProduct, locale: string): string | undefined {
  const cheapest = getCheapestChannel(model);
  const official = getCheapestOfficialChannel(model);
  if (!cheapest || !official) return undefined;
  const cheapestUsd = usd(cheapest.input_price_per_1m, (cheapest.currency || 'USD') as CurrencyCode);
  const officialUsd = usd(official.input_price_per_1m, (official.currency || 'USD') as CurrencyCode);
  if (!cheapestUsd || !officialUsd || officialUsd <= cheapestUsd) return undefined;
  const pct = Math.round(((officialUsd - cheapestUsd) / officialUsd) * 100);
  if (pct <= 0) return undefined;
  return locale === 'zh' ? `较官方低 ${pct}%` : `${pct}% below official`;
}

export function buildModelsCatalogPayload(
  models: readonly GroupedProduct[],
  locale: string,
  now: Date,
): ModelsCatalogPayload {
  const providers: ModelCatalogProviderWire[] = [];
  const providerIndexByKey = new Map<string, number>();

  const items: ModelCatalogItemWire[] = models.map((model) => {
    let pIdx: number | undefined;
    const providerName = model.providers?.name?.trim();
    if (providerName) {
      const logo = getProviderLogoSrc(model.providers) ?? undefined;
      const key = `${providerName}\0${logo ?? ''}`;
      const existing = providerIndexByKey.get(key);
      if (existing !== undefined) {
        pIdx = existing;
      } else {
        pIdx = providers.length;
        providers.push(logo ? { n: providerName, l: logo } : { n: providerName });
        providerIndexByKey.set(key, pIdx);
      }
    }

    const context = formatCatalogContext(model.context_window, locale);
    const elo = model.benchmark_arena_elo == null ? undefined : Math.round(model.benchmark_arena_elo);
    const price = lowestPriceLabel(model, locale);
    const savings = savingsLabel(model, locale);
    const flags =
      (model.hasGlobalVersion ? MODEL_FLAG_GLOBAL : 0) |
      (model.hasChinaVersion ? MODEL_FLAG_CHINA : 0) |
      (modelHasLimitedTimeOffer(model, now) ? MODEL_FLAG_PROMO : 0);
    const tags = model.variantTags
      ?.filter((tag) => Boolean(tag) && !/link$/i.test(tag))
      .slice(0, 2);

    const item: ModelCatalogItemWire = {
      s: model.slug,
      n: formatModelName(model.name),
      ch: model.versionCounts,
    };
    if (pIdx !== undefined) item.p = pIdx;
    if (context) item.c = context;
    if (elo !== undefined) item.e = elo;
    if (price) item.pr = price;
    if (savings) item.sv = savings;
    if (flags !== 0) item.f = flags;
    if (tags && tags.length > 0) item.t = tags;
    if (model.shutdown_date) item.sd = model.shutdown_date;
    if (model.replacement_model) item.rm = model.replacement_model;
    return item;
  });

  return { providers, items };
}
