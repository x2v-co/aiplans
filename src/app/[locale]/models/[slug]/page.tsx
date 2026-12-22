import { gemini4CacheWriteNote, GEMINI_4_CACHE_WRITE_SOURCE } from '@/lib/gemini-4-cache-write-note';
import { deriveProviderRegions, shouldShowChinaBadge, chinaAccessMark } from '@/lib/supported-regions';
import { getSeoIndexCatalog } from '@/lib/seo-index-data';
import { modelCanonicalSlug, modelShouldIndex } from '@/lib/seo-index-policy';
import { localizeProvider, providerDisplayName } from '@/lib/provider-display-name';
import { publicModelName } from '@/lib/public-catalog-copy';
import { localizedModelDescription } from '@/lib/model-description-locale';
import { DeepSeekWindowPrices } from '@/components/deepseek-window-prices';
import { CodexModelMeasurements } from '@/components/codex-model-measurements';
import { isCodexQuotaModel } from '@/lib/codex-pro200';
import { ClaudeProQuota } from '@/components/claude-pro-quota';
import { isClaudeProQuotaModel } from '@/lib/claude-pro-opus55';
import { ChannelRouteNote } from '@/components/channel-route-note';
import { routeInfo } from '@/lib/channel-routes';
import { LimitedTimeOfferMark } from '@/components/limited-time-offer';
import { effectivePrice } from '@/lib/effective-price';
import { billingRedirectNote } from '@/lib/billing-redirect';
import { hasOpenAIStandardTokenQuote } from '@/lib/openai-private-inference';
import { OpenAIPrivateInferenceNote } from '@/components/openai-private-inference-note';
import { modelShutdownNotice } from '@/lib/model-shutdown';
import { modelAvailabilityStatus, modelAnnouncementLabel } from '@/lib/model-announcement';
import { getTranslations } from 'next-intl/server';
import Link from "next/link";
import { AFFILIATE_LINK_REL, affiliateDisclosureText, getServerAffiliateConfig, resolveOutboundLink } from '@/lib/affiliate-links';
import { outboundChannelDataset } from '@/lib/funnel-analytics';
import { notFound, permanentRedirect } from "next/navigation";
import { legacySlugRedirect } from "@/lib/legacy-slug-redirects";
import { isGluedModelSlug } from '@/lib/glued-model-slug';
import { findModelSlugRedirect } from "@/lib/model-slug-redirects";
import { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import { ArrowLeft, CalendarDays, ExternalLink, TrendingDown, Zap, Globe } from "lucide-react";
import { sql, INT4_ARRAY } from "@/lib/db";
import { getPrimaryProvidersForModels } from "@/lib/schema-adapters";
import { getProviderLogoFallback, getProviderLogoSrc } from "@/lib/provider-branding";
import { formatPrice, type CurrencyCode } from "@/lib/currency";
import { convertToUSD } from "@/lib/currency-conversion";
import { getExchangeRateSync } from "@/lib/exchange-rates";
import {
  groupPlansByKind,
  planKindDescription,
  planKindIcon,
  planKindLabel,
} from "@/lib/plan-kinds";
import { buildMetadata, breadcrumbList, jsonLd, faqPage, SITE_URL, type Locale } from "@/lib/seo";
import { buildModelCopy } from "@/lib/model-copy";
import PriceHistoryChart, { type PriceHistoryPoint } from "@/components/price-history-chart";
import { decodeSlugParam } from "@/lib/route-params";
import SiteHeader from '@/components/SiteHeader';
import { CouponBadge } from "@/components/coupon-badge";
import { getActiveCouponMap } from "@/lib/coupons";
import { modelPageName } from '@/lib/model-names';
import { guideForModelSlug, PRICING_GUIDES } from '@/lib/pricing-guides';
import ModelBenchmarkPanel from '@/components/model-benchmark-panel';
import CodingAgentModelSection from '@/components/coding-agent-model-section';
import VariantBadges from '@/components/variant-badges';
import { isArenaBenchmark, type ModelBenchmarkScore } from '@/lib/benchmarks';
import { getCodingAgentRowsForModel } from '@/lib/coding-agents';
import { ChannelTermsBadges } from '@/components/channel-terms-badges';
import { DataTrustLabel } from '@/components/data-trust-label';
import type { ModelPlanCardRow } from '@/components/model-plan-card';
import { ModelPreview } from '@/components/model-preview';
import { ModelPlanGroups } from '@/components/model-plan-groups';
import { getModelPlans } from '@/lib/model-plans-query';
import { groupModelPlansByOwnership } from '@/lib/model-plan-groups';
import {
  channelListPriceTrust,
  isTrustModelSlug,
  usageEstimateTrust,
  variantPriceTrust,
} from '@/lib/data-trust';

import { buildModelPricingSeo, type PricingChannel } from '@/lib/model-pricing-seo';
import ModelPricingSummary from '@/components/model-pricing-summary';
import { ModelUsagePriceHeadline } from '@/components/model-usage-prices';
import { usagePriceNote, availableUsagePrices, officialUsageFallback, pricingSeoUsage, usagePriceHeadlineRange } from '@/lib/model-usage-prices';
import { getModelUsagePrices } from '@/lib/model-usage-prices-query';
import { getWhitelistPairLinksForModel } from '@/lib/compare-model-pairs-cache';
import { isTokenPriceUnit, normalizedPricePer1M } from '@/lib/compare-model-pairs';
import { ToolkitFunCallout } from '@/components/toolkit-fun-callout';

// Retain ISR300: the prior performance fix recorded 16 concurrent crawler
// renders queuing for 8–28s on the 1.5-CPU server without this cache.
// Promotions are evaluated at render time. After 300s, ISR can serve stale
// HTML while revalidating; expiry appears after successful regeneration,
// not necessarily on the first request at the cutoff.
export const revalidate = 300;
// No database-backed catalog paths are prerendered at build time.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug: rawSlug } = await params;
  const slug = decodeSlugParam(rawSlug);
  const legacyTarget = legacySlugRedirect(`/${locale === 'zh' ? 'zh' : 'en'}/models/${slug}`);
  if (legacyTarget) permanentRedirect(legacyTarget);

  // A concatenated pricing cell represents several entities, even if an old
  // row remains in the catalog. Never guess a model or follow a stale DB alias.
  if (isGluedModelSlug(slug)) notFound();

  // Get product name. An unknown slug 404s from *here*, not from the page
  // body, and there is deliberately no loading.tsx anywhere above this route.
  // Any ancestor Suspense boundary flushes a shell and locks in the 200 before
  // the page body runs, so the page's own notFound() can no longer change the
  // status — crawlers get a 200 with an empty skeleton (a soft 404). Verified:
  // with `[locale]/loading.tsx` present every unknown slug returned 200; with
  // it removed and this check here they return 404 + the not-found UI.
  const [product] = await sql<Array<{ id: number; name: string; updated_at: Date | null; pricing_unit: string | null }>>`
    SELECT id, name, updated_at, pricing_unit FROM models WHERE slug = ${slug} LIMIT 1
  `;
  if (!product) {
    const target = await findModelSlugRedirect(slug);
    if (target) permanentRedirect(`/${locale}/models/${encodeURIComponent(target)}`);
    notFound();
  }
  const indexFacts = (await getSeoIndexCatalog()).find(row => row.slug === slug);
  const productName = modelPageName(product.name, slug);

  const statsRows = await sql<PricingChannel[]>`
    SELECT cp.*, jsonb_build_object('name', p.name, 'type', p.type) AS providers
    FROM api_channel_prices cp JOIN providers p ON p.id = cp.provider_id
    WHERE cp.model_id = ${product.id} AND cp.is_available = true
      AND EXISTS (SELECT 1 FROM models m WHERE m.id = cp.model_id
        AND (m.shutdown_date IS NULL OR m.shutdown_date > (now() AT TIME ZONE 'UTC')::date))
  `;
  const metaUsagePrices = availableUsagePrices(await getModelUsagePrices(slug));
  const pricing = buildModelPricingSeo({ ...product, name: productName, slug }, statsRows,
    locale === 'zh' ? 'zh' : 'en', new Date(),
    { pricingUnit: product.pricing_unit, usage: pricingSeoUsage(statsRows, metaUsagePrices, slug) });
  return {
    ...buildMetadata({
      locale: locale === 'zh' ? 'zh' : 'en',
      // A duplicate row's page points Google at the row that should rank
      // (batch variants are noindex and keep a self canonical).
      path: `/models/${modelCanonicalSlug(slug)}`,
      noindex: !indexFacts || !modelShouldIndex(indexFacts),
      title: {
        en: `${pricing.title} | aiplans.dev`,
        zh: `${pricing.title} | aiplans.dev`,
      },
      description: { en: pricing.description, zh: pricing.description },
    }),
    keywords: [productName, ...pricing.aliases],
  };
}

// Labels come from the same catalog as the API pricing page.
const channelPreviewSize = 8;

const channelTypeColors: Record<string, string> = {
  official: 'bg-blue-100 text-blue-800',
  producer: 'bg-blue-100 text-blue-800',
  cloud: 'bg-purple-100 text-purple-800',
  aggregator: 'bg-green-100 text-green-800',
  reseller: 'bg-orange-100 text-orange-800',
};

/**
 * A channel is stored in whatever currency the vendor publishes (CNY for the
 * Chinese producers, USD for everyone else). Every channel-price read below
 * must go through this instead of assuming USD — a ¥20 row used to render as
 * "$20.00", and the raw-number sort treated ¥20 (≈$2.90) as pricier than $3.
 */
function channelCurrency(cp: { currency?: string | null } | null | undefined): CurrencyCode {
  return (cp?.currency || 'USD') as CurrencyCode;
}

// Keep the trailing decimal for whole millions without rounding 50k up to 0.1M.
function formatMonthlyTokens(tokens: number): string {
  const millions = tokens / 1_000_000;
  return `${Number.isInteger(millions) ? millions.toFixed(1) : millions}M`;
}

async function getProductWithChannels(slug: string, now = new Date()) {
  // Get model with provider info
  const [model] = await sql<any[]>`
    SELECT id, name, slug, type, pricing_unit, description, context_window, max_output_tokens,
           open_source, license, license_url, parameters, "active parameters" AS active_parameters,
           provider_ids, offical_link, released_at, created_at, updated_at, shutdown_date::text,
           replacement_model, deprecation_source_url
    FROM models
    WHERE slug = ${slug}
    LIMIT 1
  `;

  if (!model) return null;

  const modelProviders = await getPrimaryProvidersForModels([model as any]);
  const modelProvider = modelProviders.get(model.id) || null;

  // Get API channel prices
  const rawChannelPrices = await sql<any[]>`
    SELECT
      cp.*,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', v.id,
          'variant_key', v.variant_key,
          'variant_name', v.variant_name,
          'variant_kind', v.variant_kind,
          'input_price_per_1m', v.input_price_per_1m,
          'output_price_per_1m', v.output_price_per_1m,
          'cached_input_price_per_1m', v.cached_input_price_per_1m,
          'currency', v.currency,
          'price_unit', v.price_unit,
          'is_headline', v.is_headline,
          'headline_reason', v.headline_reason,
          'constraints_json', v.constraints_json,
          'source_url', v.source_url,
          'last_verified', v.last_verified,
          'notes', v.notes
        ) ORDER BY v.is_headline DESC, v.headline_rank ASC NULLS LAST, v.input_price_per_1m ASC NULLS LAST)
        FROM api_channel_price_variants v
        WHERE v.model_id = cp.model_id
          AND v.provider_id = cp.provider_id
          AND v.is_available = true
          AND v.is_public = true
      ), '[]'::jsonb) AS price_variants,
      jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'name_en', to_jsonb(p)->>'name_en',
        'slug', p.slug,
        'type', p.type,
        'logo', p.logo,
        'logo_url', p.logo_url,
        'website', p.website,
        'pricing_url', p.pricing_url,
        'api_docs_url', p.api_docs_url,
        'region', p.region,
        'access_from_china', p.access_from_china,
        'supported_regions', p.supported_regions,
        'regions_source_url', p.regions_source_url,
        'regions_verified_at', p.regions_verified_at,
        'notes', p.notes,
        'description', p.description
      ) AS providers
    FROM api_channel_prices cp
    JOIN providers p ON p.id = cp.provider_id
    WHERE cp.model_id = ${model.id} AND cp.is_available = true
      AND EXISTS (SELECT 1 FROM models m WHERE m.id = cp.model_id
        AND (m.shutdown_date IS NULL OR m.shutdown_date > (now() AT TIME ZONE 'UTC')::date))
    ORDER BY cp.input_price_per_1m ASC NULLS LAST
  `;

  const normalizedChannelPrices = rawChannelPrices.map(cp => effectivePrice(cp, now));
  const usagePrices = availableUsagePrices(await getModelUsagePrices(slug));

  // Reference rows never enter channelPrices, cheapest calculations, history,
  // SEO offers or the comparison table. Fetch only for explicitly announced models.
  const referencePrices = modelAvailabilityStatus(model.description) === 'announced'
    ? await sql<Array<{ id: number; input_price_per_1m: number | null; output_price_per_1m: number | null;
        cached_input_price_per_1m: number | null; currency: string | null; notes: string | null }>>`
        SELECT cp.id, cp.input_price_per_1m, cp.output_price_per_1m,
               cp.cached_input_price_per_1m, cp.currency, cp.notes
        FROM api_channel_prices cp JOIN providers p ON p.id = cp.provider_id
        WHERE cp.model_id = ${model.id} AND cp.is_available = false
          AND p.type IN ('official', 'producer') AND cp.price_unit = 'per_1m_tokens'
        ORDER BY cp.id
      ` : [];

  // Related models from the same producer (provider_ids[1] is the primary
  // producer in our data). Internal links distribute crawl equity and give
  // readers a next click instead of a dead end. We deliberately match on the
  // producer only — matching any shared aggregator would link unrelated models
  // that happen to both be on OpenRouter.
  const primaryProducerId = (model.provider_ids as number[] | null | undefined)?.[0] ?? null;
  let relatedModels: Array<{ slug: string; name: string }> = [];
  if (primaryProducerId) {
    relatedModels = await sql<Array<{ slug: string; name: string }>>`
      SELECT m.slug, m.name
      FROM models m
      WHERE (m.shutdown_date IS NULL OR m.shutdown_date > (now() AT TIME ZONE 'UTC')::date) AND m.id <> ${model.id}
        AND m.type ILIKE '%llm%'
        AND m.provider_ids[1] = ${primaryProducerId}
        AND EXISTS (
          SELECT 1 FROM api_channel_prices cp
          WHERE cp.model_id = m.id AND cp.is_available = true
        )
      ORDER BY m.updated_at DESC NULLS LAST
      LIMIT 4
    `;
  }

  // Fetch every current benchmark with its full scoring context. The page must
  // not compare values without retaining benchmark, version, task and metric.
  const benchmarkScores = await sql<ModelBenchmarkScore[]>`
    SELECT b.slug AS benchmark_slug, b.name AS benchmark_name,
           b.type AS benchmark_type, b.offical_url AS official_url,
           bv.version_label, bt.name AS task_name, bm.name AS metric_name,
           bm.unit, bm.higher_better, s.value, s.release_date
    FROM model_benchmark_scores s
    JOIN benchmark_tasks bt ON bt.id = s.benchmark_task_id
    JOIN benchmark_versions bv ON bv.id = bt.benchmark_version_id AND bv.is_current = true
    JOIN benchmarks b ON b.id = bv.benchmark_id
    JOIN benchmark_metrics bm ON bm.id = s.metric_id
    WHERE s.model_id = ${model.id} AND s.value IS NOT NULL
    ORDER BY b.name, bt.name, bm.name
  `;
  const arenaElo = benchmarkScores.find(isArenaBenchmark)?.value ?? null;

  const derivedProvider =
    normalizedChannelPrices.find((channel: any) => channel.providers?.type === 'producer')?.providers ||
    normalizedChannelPrices.find((channel: any) => channel.providers?.type === 'official')?.providers ||
    null;

  // Prefer the catalog producer (model_offical, then provider_ids[1]); an
  // explicitly official API channel is the fallback when ownership is missing.
  const producerId = modelProvider?.id ?? derivedProvider?.id ?? null;
  const plansData = await getModelPlans(model.id, producerId,
    usagePrices.flatMap(row => row.plan_id == null ? [] : [row.plan_id]), now, { includePriceOffers: true });

  // Return the model with provider attached
  const product = {
    ...model,
    name: publicModelName(model.name),
    providers: modelProvider || derivedProvider
  };

  // Fetch price history for all channels of this model (latest 500 events,
  // typically ~90 days worth). Join to api_channel_prices → providers.
  const channelIds = normalizedChannelPrices.map((cp: any) => cp.id);
  const priceHistory: PriceHistoryPoint[] = [];
  if (channelIds.length > 0) {
    // Per-channel window, not one global LIMIT: a fast-changing aggregator
    // (hundreds of events) otherwise fills the cap and starves every other
    // provider, so official/CN lines never appear. 150 events/channel covers
    // months of changes and stays within chart payload limits.
    const historyRows = await sql<any[]>`
      SELECT channel_price_id, new_input_price, new_output_price, currency, recorded_at
      FROM (
        SELECT
          channel_price_id, new_input_price, new_output_price, currency, recorded_at,
          row_number() OVER (PARTITION BY channel_price_id ORDER BY recorded_at DESC) AS rn
        FROM price_history
        WHERE channel_price_id = ANY(${sql.array(channelIds, INT4_ARRAY)})
      ) ranked
      WHERE rn <= 150
      ORDER BY recorded_at ASC
    `;

    const providerByChannelId = new Map<number, { slug: string; name: string }>();
    for (const cp of normalizedChannelPrices) {
      if (cp.providers?.slug) {
        providerByChannelId.set(cp.id, {
          slug: cp.providers.slug,
          name: cp.providers.name,
        });
      }
    }

    for (const h of historyRows) {
      const prov = providerByChannelId.get(h.channel_price_id);
      if (!prov) continue;
      priceHistory.push({
        channelPriceId: h.channel_price_id,
        providerSlug: prov.slug,
        providerName: prov.name,
        recordedAt: h.recorded_at,
        newInputPrice: h.new_input_price,
        newOutputPrice: h.new_output_price,
        currency: h.currency,
      });
    }
  }

  return {
    product,
    channelPrices: normalizedChannelPrices,
    referencePrices,
    usagePrices,
    plans: plansData,
    producerId,
    arenaElo,
    benchmarkScores,
    priceHistory,
    relatedModels: relatedModels.map(model => ({ ...model, name: publicModelName(model.name) })),
  };
}

export default async function ModelPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug: rawSlug } = await params;
  const slug = decodeSlugParam(rawSlug);
  const legacyTarget = legacySlugRedirect(`/${locale === 'zh' ? 'zh' : 'en'}/models/${slug}`);
  if (legacyTarget) permanentRedirect(legacyTarget);
  if (isGluedModelSlug(slug)) notFound();
  const now = new Date();
  const affiliateConfig = getServerAffiliateConfig();
  const [data, couponByProvider] = await Promise.all([
    getProductWithChannels(slug, now),
    getActiveCouponMap('api'),
  ]);

  if (!data) {
    const target = await findModelSlugRedirect(slug);
    if (target) permanentRedirect(`/${locale}/models/${encodeURIComponent(target)}`);
    notFound();
  }

  const { product: rawProduct, channelPrices: rawChannelPrices, usagePrices: rawUsagePrices,
    referencePrices, plans, arenaElo, benchmarkScores, priceHistory: rawHistory, relatedModels, producerId } = data;
  const product = { ...rawProduct, providers: localizeProvider(rawProduct.providers, locale) };
  const channelPrices = rawChannelPrices.map(cp => {
    const provider = localizeProvider(cp.providers, locale);
    const route = routeInfo(provider?.slug, rawProduct.slug);
    return { ...cp, providers: route && provider ? { ...provider, name: route.name } : provider };
  });
  const usagePrices = rawUsagePrices.map(row => ({ ...row, provider_name: providerDisplayName({ name: row.provider_name, slug: row.provider_slug }, locale) }));
  const priceHistory = rawHistory.map(row => ({ ...row,
    providerName: providerDisplayName({ name: row.providerName, slug: row.providerSlug }, locale) }));
  const officialUsagePrices = officialUsageFallback(channelPrices, usagePrices, rawProduct.slug);
  const officialUsageRange = usagePriceHeadlineRange(officialUsagePrices);
  const officialUsageHeadline = officialUsageRange?.low;
  // Agent-harness results (Claude Code, Codex, ...) on this host model. Renders
  // nothing for the vast majority of models that AA has not evaluated.
  const codingAgentRows = await getCodingAgentRowsForModel(product.id);
  const isZh = locale === 'zh';
  const t = await getTranslations({ locale, namespace: 'modelDetail' });
  const apiT = await getTranslations({ locale, namespace: 'apiPricing' });
  const showTrust = isTrustModelSlug(slug);
  const productName = modelPageName(product.name, slug);
  const shutdownMessages = await getTranslations({ locale, namespace: 'modelShutdown' });
  const shutdown = modelShutdownNotice(product.shutdown_date, locale, now);
  const announcementMessages = await getTranslations({ locale, namespace: 'modelAnnouncement' });
  const announcementLabel = modelAnnouncementLabel(product.description, { announced: announcementMessages('announced') });
  const description = localizedModelDescription(product.slug, product.description, locale,
    announcementLabel ? [] : officialUsagePrices.flatMap(row => {
      const note = usagePriceNote(row);
      return note ? [note] : [];
    }));
  const billingNote = billingRedirectNote(product.slug, locale);
  const guideSlug = guideForModelSlug(product.slug);
  const pricing = buildModelPricingSeo({ ...product, name: productName }, channelPrices,
    isZh ? 'zh' : 'en', now,
    { pricingUnit: product.pricing_unit, usage: pricingSeoUsage(channelPrices, usagePrices, rawProduct.slug) });

  // Plans can come from several providers (a bundled plan may include
  // third-party models), so normalize to USD before ordering — otherwise a
  // ¥40 plan sorts above a $20 one.
  const planPriceUSD = (plan: ModelPlanCardRow): number =>
    (plan.price || 0) * getExchangeRateSync(plan.currency || 'USD', 'USD');

  const planRows = plans as ModelPlanCardRow[];

  const sortedPlans = [...planRows].sort((a, b) => {
    if (a.tier === 'free' && b.tier !== 'free') return -1;
    if (b.tier === 'free' && a.tier !== 'free') return 1;
    return planPriceUSD(a) - planPriceUSD(b);
  });

  // A model now commonly maps to several product lines at once (chat, coding,
  // agent), so the plan list is grouped instead of being one flat price ladder.
  const ownershipGroups = groupModelPlansByOwnership(sortedPlans, producerId);
  const planKindGroups = groupPlansByKind(sortedPlans, (plan) => plan.plan_kind);

  // "Recommended" is per ownership group and product line. `tier === 'pro'` matches the Pro
  // tier of every line, so a model sold as both a chat and a coding plan used to
  // light up two blue-bordered cards in the same grid.
  const recommendedPlanIds = new Set<number>(
    ownershipGroups.flatMap(group => group.kindGroups)
      .map(({ plans: kindPlans }) =>
        kindPlans.find((plan) => plan.tier === 'pro' && !plan.name.includes('Max'))?.id,
      )
      .filter((id): id is number => id != null),
  );

  // "Best Value" is a single winner, not a predicate. The old check flagged
  // every plan with a >15% annual discount, so GLM Coding Lite and Max both
  // wore the badge on the same page.
  const annualDiscount = (plan: any): number =>
    plan.annual_price && plan.price ? 1 - plan.annual_price / (plan.price * 12) : 0;

  const bestValuePlanId: number | null = sortedPlans
    .filter((plan) => annualDiscount(plan) > 0.15)
    .sort((a, b) => annualDiscount(b) - annualDiscount(a))[0]?.id ?? null;

  // Find official and cheapest. The SQL ORDER BY is on the raw
  // input_price_per_1m number, which is wrong across currencies (a ¥6 row
  // sorts above a $1 row even though ¥6 ≈ $0.87), so re-sort by
  // USD-normalised price before picking the cheapest and before rendering.
  const officialChannel = (channelPrices as any[]).find((cp) => cp.providers?.type === 'official' || cp.providers?.type === 'producer');
  const sortedChannelPrices = [...(channelPrices as any[])].sort((a, b) => {
    const aUsd = a.input_price_per_1m == null ? Infinity : convertToUSD(Number(a.input_price_per_1m), channelCurrency(a));
    const bUsd = b.input_price_per_1m == null ? Infinity : convertToUSD(Number(b.input_price_per_1m), channelCurrency(b));
    return aUsd - bUsd;
  });
  const cheapestChannel = pricing.cheapest && sortedChannelPrices.find(cp => cp.id === pricing.cheapest!.id);
  const cheapestUsageRange = cheapestChannel ? undefined : usagePriceHeadlineRange([
    ...officialUsagePrices, ...usagePrices.filter(row => row.plan_id != null),
  ]);
  const cheapestUsageHeadline = cheapestUsageRange?.low;

  const officialHistoryProviderSlugs: string[] = [...new Set(
    sortedChannelPrices
      .filter((cp) => cp.providers?.type === 'producer' || cp.providers?.type === 'official')
      .map((cp) => cp.providers?.slug as string | undefined)
      .filter((s): s is string => Boolean(s)),
  )];

  // Data-driven, localized summary + FAQ for SEO/GEO. Derived entirely from
  // the facts already queried (no invented capabilities), so every model page
  // gets unique crawlable prose and a FAQPage without hand-written blurbs.
  const modelCopy = buildModelCopy(
    {
      name: productName,
      producerName: product.providers?.name,
      modelType: product.type,
      contextWindow: product.context_window,
      maxOutputTokens: product.max_output_tokens,
      channels: channelPrices as any[],
      officialChannel,
      cheapestChannel,
      plans: plans as any[],
      arenaElo,
    },
    (locale === 'zh' ? 'zh' : 'en') as Locale,
  );

  // aiplans compares vendor prices and sells nothing itself, so this is a
  // `Service` (the model API) whose AggregateOffer points at the vendors as
  // sellers — not a `Product`. A Product+Offer opts the page into Google's
  // merchant-listing / product-snippet checks (shippingDetails,
  // hasMerchantReturnPolicy, aggregateRating, review), none of which can be
  // filled honestly. No ratings or reviews are emitted; benchmark scores stay
  // in the visible page, not in markup.
  const productJsonLd = !pricing.aggregateOffer ? null : jsonLd({
    '@type': 'Service',
    serviceType: 'AI Model API',
    name: productName,
    alternateName: pricing.aliases,
    description: description || (pricing.mode === 'usage' ? pricing.description : `${productName} — ${product.context_window?.toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US') ?? 'N/A'} token context window. API pricing compared across ${channelPrices.length} channels.`),
    image: `${SITE_URL}/${locale}/models/${product.slug}/opengraph-image`,
    url: `${SITE_URL}/${locale}/models/${product.slug}`,
    ...(product.providers?.name
      ? { brand: { '@type': 'Brand', name: product.providers.name },
          provider: { '@type': 'Organization', name: product.providers.name } }
      : {}),
    category: 'AI Model API',
    offers: pricing.aggregateOffer,
  });

  const breadcrumbJsonLd = breadcrumbList([
    { name: isZh ? '首页' : 'Home', url: `${SITE_URL}/${locale}` },
    { name: isZh ? 'API 价格' : 'API Pricing', url: `${SITE_URL}/${locale}/api-pricing` },
    { name: productName, url: `${SITE_URL}/${locale}/models/${product.slug}` },
  ]);

  // Savings vs the official channel, compared in USD — a ¥20 official row and
  // a $3 aggregator row cannot be subtracted directly. Returns null when there
  // is no official baseline, the channel IS the official baseline, or it is
  // not cheaper.
  const calculateSavings = (cp: any) => {
    if (!officialChannel || cp.id === officialChannel.id) return null;
    const price = cp.input_price_per_1m;
    const officialPrice = officialChannel.input_price_per_1m;
    // 0 is a real price (limited-time free), not a missing one.
    if (!officialPrice || price == null) return null;
    const priceUSD = convertToUSD(Number(price), channelCurrency(cp));
    const officialUSD = convertToUSD(Number(officialPrice), channelCurrency(officialChannel));
    if (!officialUSD) return null;
    const savings = ((officialUSD - priceUSD) / officialUSD) * 100;
    return savings > 0.1 ? savings.toFixed(1) : null;
  };
  const cheapestSavings = cheapestChannel ? calculateSavings(cheapestChannel) : null;
  const popularComparisons = await getWhitelistPairLinksForModel(product.slug, 6);
  const hasStandardTokenPrice = sortedChannelPrices.some(
    (cp: {
      variant?: string[];
      price_unit?: string | null;
      input_price_per_1m?: number | null;
      output_price_per_1m?: number | null;
    }) => {
      if (cp.variant?.length || !isTokenPriceUnit(cp.price_unit)) return false;
      const input = normalizedPricePer1M(cp.input_price_per_1m, cp.price_unit);
      const output = normalizedPricePer1M(cp.output_price_per_1m, cp.price_unit);
      return input != null && output != null && (input > 0 || output > 0);
    },
  );
  const showLongContextToolkitCallout =
    !announcementLabel
    && product.context_window != null
    && Number(product.context_window) >= 128000
    && hasStandardTokenPrice;

  return (
    <div className="min-h-screen bg-gradient-to-b from-white to-zinc-50 dark:from-black dark:to-zinc-900">
      {productJsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: productJsonLd }} />
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: breadcrumbJsonLd }} />
      {!announcementLabel && pricing.faqs.length > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: faqPage(pricing.faqs) }}
        />
      )}
      <SiteHeader locale={locale} />

      {/* Main Content */}
      <main className="container mx-auto min-w-0 px-4 py-8 [overflow-wrap:anywhere] [&_[data-slot=card]]:min-w-0 [&_[data-slot=badge]]:max-w-full [&_[data-slot=badge]]:whitespace-normal">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-sm text-zinc-500 mb-6">
          <Link href={`/${locale}/api-pricing`} className="flex items-center gap-1 hover:text-blue-600">
            <ArrowLeft className="w-4 h-4" /> {t('backToApiPricing')}
          </Link>
        </div>

        {/* Product Header */}
        <div className="mb-8">
          <div className="flex items-center gap-4 mb-4">
            {getProviderLogoSrc(product.providers) ? (
              <img
                src={getProviderLogoSrc(product.providers)!}
                alt={product.providers?.name || productName}
                className="w-16 h-16 shrink-0 object-contain"
              />
            ) : (
              <span className="shrink-0 text-5xl">{getProviderLogoFallback(product.providers)}</span>
            )}
            <div className="min-w-0 flex-1">
              <h1 className="text-3xl font-bold flex flex-wrap items-center gap-2">
                {pricing.title}
                <VariantBadges slug={product.slug} locale={locale} />
              </h1>
              {description && <p className="mt-3 whitespace-pre-line text-zinc-600 dark:text-zinc-400">{description}</p>}
              <p className="text-zinc-600">{product.providers?.name} • {isZh ? 'API 定价对比' : 'API Price Comparison'}</p>
            </div>
          </div>
          <p className="mb-3 text-sm text-zinc-500">{isZh ? '也称' : 'Also known as'}: {pricing.aliases.join(' · ')}</p>
          {!announcementLabel && <ModelPricingSummary affiliateConfig={affiliateConfig} pricing={pricing} locale={locale} now={now} officialUsagePrices={officialUsagePrices} />}
          {!announcementLabel && (
            <nav aria-label={isZh ? '本页导航' : 'On this page'}
              className="mb-5 flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-blue-600 dark:text-blue-400">
              {channelPrices.length > 0 && <a className="hover:underline" href="#channel-prices">{t('channelPriceComparison')}</a>}
              <a className="hover:underline" href="#price-history">{isZh ? '历史价格' : 'Price history'}</a>
              {plans.length > 0 && <a className="hover:underline" href="#subscription-plans">{isZh ? '订阅套餐' : 'Plans'}</a>}
              {benchmarkScores.length > 0 && <a className="hover:underline" href="#benchmark-heading">{isZh ? '性能评测' : 'Benchmarks'}</a>}
            </nav>
          )}
          {gemini4CacheWriteNote(product.slug, locale) && (
            <p className="my-3 text-sm text-zinc-600 dark:text-zinc-400">
              {gemini4CacheWriteNote(product.slug, locale)}{' '}
              <a href={GEMINI_4_CACHE_WRITE_SOURCE} target="_blank" rel="noopener noreferrer" className="underline">{isZh ? 'Google 官方说明' : 'Google documentation'}</a>
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            {product.context_window && (
              <Badge variant="outline" className="text-sm">
                📏 Context: {product.context_window.toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US')} tokens
              </Badge>
            )}
            {arenaElo != null && (
              <Badge variant="outline" className="text-sm">
                🏟️ Agent Arena: {arenaElo.toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US', { maximumFractionDigits: 1 })}%
              </Badge>
            )}
            {product.open_source === true && (
              <Badge variant="outline" className="text-sm">{isZh ? '开放权重' : 'Open weights'}</Badge>
            )}
            {product.parameters && (
              <Badge variant="outline" className="text-sm">
                {isZh ? '总参数' : 'Total parameters'}: {product.parameters}
                {product.active_parameters && <> · {isZh ? '激活参数' : 'Active'}: {product.active_parameters}</>}
              </Badge>
            )}
            {product.license && (
              <Badge variant="outline" className="text-sm">
                {product.license_url ? (
                  <a href={product.license_url} target="_blank" rel="noopener noreferrer" className="underline">
                    {product.license}
                  </a>
                ) : product.license}
              </Badge>
            )}
            {(product.released_at || product.created_at) && (
              <Badge variant="outline" className="gap-1.5 text-sm">
                <CalendarDays className="h-3.5 w-3.5" />
                {product.released_at
                  ? locale === 'zh' ? '发布于' : 'Released'
                  : locale === 'zh' ? '收录于' : 'Added'}{' '}
                {new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : 'en-US', {
                  dateStyle: 'medium',
                  timeZone: 'Asia/Singapore',
                }).format(new Date(product.released_at ?? product.created_at))}
              </Badge>
            )}
          </div>

          {/* Data-driven model summary — unique, factual prose for crawlers and
              answer engines (GEO). Omitted facts are simply absent, never invented. */}
          {!announcementLabel && <p className="mt-4 text-zinc-700 dark:text-zinc-300 leading-relaxed max-w-4xl">
            {modelCopy.summary}
          </p>}
        </div>

        {announcementLabel && (
          <section role="note" className="mb-8 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
            <Badge variant="outline">{announcementLabel}</Badge>
            <p className="mt-2">{announcementMessages('referenceNote')}</p>
            {referencePrices.map(reference => (
              <div key={reference.id} className="mt-4 space-y-1">
                <h2 className="font-semibold">{announcementMessages('referencePrice')}</h2>
                <p>{announcementMessages('input', { price: formatPrice(reference.input_price_per_1m, channelCurrency(reference), locale) })}</p>
                <p>{announcementMessages('output', { price: formatPrice(reference.output_price_per_1m, channelCurrency(reference), locale) })}</p>
                <p>{announcementMessages('cachedInput', { price: formatPrice(reference.cached_input_price_per_1m, channelCurrency(reference), locale) })}</p>
                {reference.notes && <p className="text-sm">{reference.notes}</p>}
              </div>
            ))}
            {product.offical_link && (
              <a href={product.offical_link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm underline">
                {announcementMessages('source')} <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </section>
        )}
        {shutdown && (
          <div role="note" className="mb-8 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
            <p>
              <Badge variant="outline">{shutdownMessages(shutdown.status, { date: shutdown.date })}</Badge>
              {product.replacement_model && <>; {shutdownMessages('replacement', { model: product.replacement_model })}</>}
            </p>
            {product.deprecation_source_url && (
              <a href={product.deprecation_source_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm underline">
                {shutdownMessages('source')} <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}
        {billingNote && (
          <div role="note" className="mb-8 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
            {billingNote}
          </div>
        )}

        {showTrust && (
          <p className="mb-6 max-w-4xl text-sm text-zinc-600 dark:text-zinc-300">
            {isZh
              ? '本页属于根据首页热门入口选取的核验页面。每条关键价格和权益都标出来源、适用条件、最近核验时间，以及是否过期或估算。估算不是确定权益。'
              : 'This page was selected for review using homepage popular entries. Each key price and entitlement shows its source, conditions, last verification, and whether it is expired or an estimate. Estimates are not confirmed entitlements.'}
          </p>
        )}

        {/* Detailed Comparison Table */}
        <Card id="channel-prices" className="min-w-0 scroll-mt-20">
          <CardHeader>
            <CardTitle>📊 {t('channelPriceComparison')}</CardTitle>
            <CardDescription>
              {isZh ? `对比 ${product.name} 的 ${channelPrices.length} 个可用渠道`
                : `Compare ${product.name} API prices across ${channelPrices.length} available channels`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ModelPreview kind="channels" count={sortedChannelPrices.length} limit={channelPreviewSize} locale={locale}>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Channel</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Input / 1M</TableHead>
                    <TableHead className="text-right">Output / 1M</TableHead>
                    <TableHead className="text-center">Rate Limit</TableHead>
                    {isZh && <TableHead className="text-center">中国大陆支持</TableHead>}
                    <TableHead className="text-right">vs Official</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                {sortedChannelPrices.map((cp: any, index: number) => {
                  const isOfficial = cp.providers.type === 'official' || cp.providers.type === 'producer';
                  const isCheapest = cp.id === cheapestChannel?.id;
                  const savings = calculateSavings(cp);

                  return (
                    <TableBody key={cp.id} data-preview-extra={index >= channelPreviewSize || undefined} className="border-b last:border-0">
                      <TableRow className={isCheapest ? "bg-green-50 dark:bg-green-950/30" : ""}>
                        <TableCell className="font-medium whitespace-normal">
                          <div className="flex flex-wrap items-center gap-2">
                            {cp.providers.name}
                            {Array.isArray(cp.price_variants) && cp.price_variants.length > 1 && (
                              <Badge variant="secondary" className="text-xs">
                                {cp.price_variants.length} {isZh ? '档报价' : 'variants'}
                              </Badge>
                            )}
                            {isCheapest && (
                              <Badge className="bg-green-600 text-xs">💰 Best Price</Badge>
                            )}
                            {isOfficial && (
                              <Badge variant="outline" className="text-xs">🏢 Official</Badge>
                            )}
                          </div>
                          <ChannelRouteNote providerSlug={cp.providers.slug} modelSlug={product.slug} locale={locale} />
                          <ChannelTermsBadges terms={cp} />
                          <DeepSeekWindowPrices variants={cp.price_variants} />
                          <LimitedTimeOfferMark row={cp} locale={locale} now={now} />
                          {showTrust && (
                            <DataTrustLabel fact={channelListPriceTrust(cp, locale, now)} locale={locale} />
                          )}
                        </TableCell>
                        <TableCell>
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${channelTypeColors[cp.providers.type] || 'bg-gray-100'}`}>
                            {channelTypeColors[cp.providers.type] ? apiT(`channelTypes.${cp.providers.type === 'producer' ? 'official' : cp.providers.type}`) : cp.providers.type}
                          </span>
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {formatPrice(cp.input_price_per_1m, channelCurrency(cp), locale)}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {formatPrice(cp.output_price_per_1m, channelCurrency(cp), locale)}
                        </TableCell>
                        <TableCell className="text-center text-sm">
                          {cp.rate_limit || '-'}
                        </TableCell>
                        {isZh && <TableCell className="text-center">
                          <span className="text-zinc-400">{chinaAccessMark(deriveProviderRegions(cp.providers))}</span>
                        </TableCell>}
                        <TableCell className="text-right">
                          {savings ? (
                            <span className={Number(savings) > 0 ? "text-green-600 font-medium" : "text-zinc-400"}>
                              {Number(savings) > 0 ? `-${savings}%` : '-'}
                            </span>
                          ) : isOfficial ? (
                            <span className="text-blue-600 font-medium">Baseline</span>
                          ) : (
                            <span className="text-zinc-400">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col items-end gap-1.5">
                            {cp.providers.website && (() => {
                              const outbound = resolveOutboundLink(cp.providers.website, cp.providers.slug, affiliateConfig);
                              if (!outbound) return null;
                              return (
                                <>
                                  <a
                                    href={outbound.href}
                                    target="_blank"
                                    rel={outbound.affiliate ? AFFILIATE_LINK_REL : 'noopener noreferrer'}
                                    {...outboundChannelDataset({
                                      channelSlug: cp.providers.slug,
                                      channelType: cp.providers.type,
                                      modelSlug: slug,
                                    })}
                                  >
                                    <Button variant="outline" size="sm" className="gap-1">
                                      Visit <ExternalLink className="w-3 h-3" />
                                    </Button>
                                  </a>
                                  {outbound.affiliate && (
                                    <span className="text-[10px] text-zinc-500">{affiliateDisclosureText(locale)}</span>
                                  )}
                                </>
                              );
                            })()}
                            <CouponBadge
                              coupons={couponByProvider[cp.providers.slug] ?? []}
                              locale={locale}
                              placement="model"
                              channelSlug={cp.providers.slug}
                              channelType={cp.providers.type}
                              modelSlug={slug}
                              size="xs"
                              align="end"
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                      {cp.notes?.startsWith('[needs-verification]') && (
                        <TableRow><TableCell colSpan={8} className="whitespace-normal text-xs text-amber-700 dark:text-amber-400">{cp.notes}</TableCell></TableRow>
                      )}
                      {Array.isArray(cp.price_variants) && cp.price_variants.length > 1 && (
                          <TableRow key={`${cp.id}-variants`} className="bg-zinc-50/70 dark:bg-zinc-900/50">
                            <TableCell colSpan={8} className="whitespace-normal">
                              <details className="text-sm">
                                <summary className="cursor-pointer text-zinc-600 hover:text-blue-600">
                                  {isZh ? '查看该渠道的全部报价变体' : 'Show all price variants for this channel'}
                                </summary>
                                <div className="mt-3 grid gap-2 md:grid-cols-2 lg:grid-cols-3">
                                  {cp.price_variants.map((variant: any) => (
                                    <div key={variant.id} className="min-w-0 rounded-md border bg-white p-3 dark:bg-zinc-950">
                                      <div className="mb-1 flex items-center gap-2">
                                        <span className="font-medium">{variant.variant_name}</span>
                                        {variant.is_headline && <Badge className="text-xs">{isZh ? '默认' : 'Default'}</Badge>}
                                      </div>
                                      <div className="font-mono text-xs text-zinc-600">
                                        {formatPrice(variant.input_price_per_1m, channelCurrency(variant), locale)} / {formatPrice(variant.output_price_per_1m, channelCurrency(variant), locale)} per 1M
                                      </div>
                                      {variant.variant_kind && (
                                        <div className="mt-1 text-xs text-zinc-500">{variant.variant_kind}</div>
                                      )}
                                      {showTrust && (
                                        <DataTrustLabel fact={variantPriceTrust(variant, cp, locale, now)} locale={locale} />
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </details>
                            </TableCell>
                          </TableRow>
                        )}
                    </TableBody>
                  );
                })}
              </Table>
            </ModelPreview>
          </CardContent>
        </Card>

        {/* Price History Chart */}
        <Card id="price-history" className="mt-8 scroll-mt-20">
          <CardHeader>
            <CardTitle>{isZh ? '📈 历史价格曲线' : '📈 Price History'}</CardTitle>
            <CardDescription>
              {isZh
                ? '每次 scraper 检测到价格变动都会入库。相同日期的多次变动会取最后一次；未变动的渠道用最近一次价格平铺。'
                : 'Every scraper-detected price change is recorded. Same-day multiple changes take the last value; unchanged channels carry the last observed price forward.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PriceHistoryChart
              history={priceHistory}
              locale={isZh ? 'zh' : 'en'}
              officialProviderSlugs={officialHistoryProviderSlugs}
            />
          </CardContent>
        </Card>

        {/* Quick Stats */}
        {!announcementLabel && <div className="grid grid-cols-1 md:grid-cols-3 gap-6 my-8">
          {/* Cheapest Option */}
          <Card className={cheapestChannel?.id === officialChannel?.id ? "border-blue-500" : "border-green-500"}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Zap className="w-4 h-4 text-green-600" /> 💰 {t('cheapestOption')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{cheapestChannel?.providers?.name || cheapestUsageHeadline?.plan_name || cheapestUsageHeadline?.provider_name || 'N/A'}</div>
              {cheapestUsageHeadline ? <ModelUsagePriceHeadline row={cheapestUsageHeadline} high={cheapestUsageRange?.high} locale={locale} /> : <>
                <div className="text-3xl font-bold text-green-600 mt-1">
                  {formatPrice(cheapestChannel?.input_price_per_1m, channelCurrency(cheapestChannel), locale)}
                  <span className="text-sm font-normal text-zinc-500">/1M input</span>
                </div>
                <div className="text-xl text-zinc-600 mt-1">
                  {formatPrice(cheapestChannel?.output_price_per_1m, channelCurrency(cheapestChannel), locale)}
                  <span className="text-sm font-normal text-zinc-500">/1M output</span>
                </div>
              </>}
              {cheapestSavings && (
                <div className="text-sm text-green-600 mt-2 font-medium">
                  💸 Save {cheapestSavings}% vs official
                </div>
              )}
              {shouldShowChinaBadge(deriveProviderRegions(cheapestChannel?.providers), locale) && (
                <Badge className="mt-2 bg-green-100 text-green-800">国内可用</Badge>
              )}
              {showTrust && cheapestChannel && (
                <DataTrustLabel fact={channelListPriceTrust(cheapestChannel, locale, now)} locale={locale} />
              )}
              {cheapestChannel?.providers?.website && (
                <a
                  href={cheapestChannel.providers.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  {isZh ? '访问官网' : 'Visit website'}
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </CardContent>
          </Card>

          {/* Official Price */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Globe className="w-4 h-4 text-blue-600" /> 🏢 {t('officialPrice')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{officialChannel?.providers?.name || officialUsageHeadline?.provider_name || 'N/A'}</div>
              {officialUsageHeadline && <ModelUsagePriceHeadline row={officialUsageHeadline} high={officialUsageRange?.high} locale={locale} />}
              {officialChannel && officialUsagePrices.length === 0 ? (
                <>
                  <div className="text-3xl font-bold mt-1">
                    {formatPrice(officialChannel.input_price_per_1m, channelCurrency(officialChannel), locale)}
                    <span className="text-sm font-normal text-zinc-500">/1M input</span>
                  </div>
                  <div className="text-xl text-zinc-600 mt-1">
                    {formatPrice(officialChannel.output_price_per_1m, channelCurrency(officialChannel), locale)}
                    <span className="text-sm font-normal text-zinc-500">/1M output</span>
                  </div>
                  {shouldShowChinaBadge(deriveProviderRegions(officialChannel.providers), locale) && (
                    <Badge variant="outline" className="mt-2">国内可用</Badge>
                  )}
                  {showTrust && (
                    <DataTrustLabel fact={channelListPriceTrust(officialChannel, locale, now)} locale={locale} />
                  )}
                  {officialChannel.providers?.website && (
                    <a
                      href={officialChannel.providers.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {isZh ? '访问官网' : 'Visit website'}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </>
              ) : officialUsagePrices.length === 0 ? (
                <div className="text-zinc-500 mt-2">{isZh ? '暂无官方渠道' : 'No official channel available'}</div>
              ) : null}
              {hasOpenAIStandardTokenQuote(officialChannel) && <OpenAIPrivateInferenceNote locale={locale} />}
            </CardContent>
          </Card>

          {/* China support is shown only with sourced country evidence. */}
          {isZh && channelPrices.some((cp) => shouldShowChinaBadge(deriveProviderRegions(cp.providers), locale)) && <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                🇨🇳 {t('bestInChina')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {(() => {
                const chinaOptions = (channelPrices as any[])
                  .filter((cp) => shouldShowChinaBadge(deriveProviderRegions(cp.providers), locale))
                  .sort((a, b) => {
                    const aUsd = a.input_price_per_1m == null ? Infinity : convertToUSD(Number(a.input_price_per_1m), channelCurrency(a));
                    const bUsd = b.input_price_per_1m == null ? Infinity : convertToUSD(Number(b.input_price_per_1m), channelCurrency(b));
                    return aUsd - bUsd;
                  });
                const cheapestChina = chinaOptions[0];
                return cheapestChina ? (
                  <>
                    <div className="text-2xl font-bold">{cheapestChina.providers?.name}</div>
                    <div className="text-3xl font-bold mt-1">
                      {formatPrice(cheapestChina.input_price_per_1m, channelCurrency(cheapestChina), locale)}
                      <span className="text-sm font-normal text-zinc-500">/1M input</span>
                    </div>
                    <div className="text-xl text-zinc-600 mt-1">
                      {formatPrice(cheapestChina.output_price_per_1m, channelCurrency(cheapestChina), locale)}
                      <span className="text-sm font-normal text-zinc-500">/1M output</span>
                    </div>
                    <Badge className="mt-2 bg-green-100 text-green-800">
                      {isZh ? '支付宝/微信可用' : 'Alipay/WeChat Pay accepted'}
                    </Badge>
                    {showTrust && (
                      <DataTrustLabel fact={channelListPriceTrust(cheapestChina, locale, now)} locale={locale} />
                    )}
                    {cheapestChina.providers?.website && (
                      <a
                        href={cheapestChina.providers.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        {isZh ? '访问官网' : 'Visit website'}
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </>
                ) : (
                  <div className="text-zinc-500">{t('noChinaOptions')}</div>
                );
              })()}
            </CardContent>
          </Card>}
        </div>}

        <Separator className="my-8" />

        {/* Estimated Costs. Channels publish in different currencies (CNY vs
            USD), so each cost is normalised to USD before comparison —
            otherwise a ¥20/¥100 row is totalled as if it were $20/$100. */}
        <Card className="mt-8">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center justify-between gap-3">
              <span>{isZh ? '💵 预估月度费用' : '💵 Estimated Monthly Costs'}</span>
              <Link href={`/${locale}/calculator?models=${encodeURIComponent(product.slug)}`}>
                <Button variant="outline" size="sm">{isZh ? '自定义用量计算' : 'Calculate custom usage'}</Button>
              </Link>
            </CardTitle>
            <CardDescription>
              {isZh
                ? '基于典型使用比例（输入:输出 = 2:1），所有渠道统一换算为美元对比'
                : 'Based on typical usage patterns (input:output = 2:1 ratio); all channels converted to USD for comparison'}
              {showTrust && <DataTrustLabel fact={usageEstimateTrust(locale, now)} locale={locale} />}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="min-w-0 w-full max-w-full overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Usage Level</TableHead>
                    <TableHead>Tokens/Month</TableHead>
                    {sortedChannelPrices.slice(0, 4).map((cp: any) => (
                      <TableHead key={cp.id} className="text-right">
                        {cp.providers.name}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[
                    { level: '🐣 Light', inputTokens: 100000, outputTokens: 50000 },
                    { level: '📊 Medium', inputTokens: 1000000, outputTokens: 500000 },
                    { level: '🚀 Heavy', inputTokens: 10000000, outputTokens: 5000000 },
                    { level: '🏢 Enterprise', inputTokens: 100000000, outputTokens: 50000000 },
                  ].map((usage) => (
                    <TableRow key={usage.level}>
                      <TableCell className="font-medium">{usage.level}</TableCell>
                      <TableCell>
                        {formatMonthlyTokens(usage.inputTokens)} in + {formatMonthlyTokens(usage.outputTokens)} out
                      </TableCell>
                      {sortedChannelPrices.slice(0, 4).map((cp: any) => {
                        const costInChannelCurrency = cp.input_price_per_1m == null || cp.output_price_per_1m == null ? null :
                          (Number(cp.input_price_per_1m) * usage.inputTokens) / 1000000 +
                          (Number(cp.output_price_per_1m) * usage.outputTokens) / 1000000;
                        const cost = costInChannelCurrency == null ? null : convertToUSD(costInChannelCurrency, channelCurrency(cp));
                        return (
                          <TableCell key={cp.id} className="text-right font-mono font-semibold">
                            {formatPrice(cost, 'USD', locale)}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        {showLongContextToolkitCallout && (
          <ToolkitFunCallout
            variant="model"
            locale={locale}
            modelSlug={product.slug}
            modelName={productName}
            className="mt-8"
          />
        )}

        {/* Subscription Plans Section */}
        {plans.length > 0 && (
          <>
            <section id="subscription-plans" className="my-8 scroll-mt-20">
              <div className="mb-6">
                <h2 className="text-2xl font-bold mb-2">
                  {isZh ? '💳 订阅套餐' : '💳 Subscription Plans'}
                </h2>
                <p className="text-zinc-600">
                  {isZh
                    ? `先列出 ${product.providers?.name || product.name} 的官网套餐，再列出已关联的第三方套餐；各组内按产品线分类。`
                    : `Plans from ${product.providers?.name || product.name} come first, followed by linked third-party plans; each group is organized by product line.`}
                </p>
              </div>

              <ModelPlanGroups groups={ownershipGroups} locale={locale} now={now}
                usagePrices={usagePrices} recommendedPlanIds={recommendedPlanIds} bestValuePlanId={bestValuePlanId} />

              <Link href={`/${locale}/compare/plans/${slug}`} className="mt-4 inline-block text-sm text-blue-600 hover:underline dark:text-blue-400">
                {isZh ? `${productName} 订阅套餐价格对比` : `${productName} subscription plans & pricing`}
              </Link>

              {/* Quick Comparison. With more than one product line present, "which
                  line" is the reader's first question and the Free/Pro/Max ladder is
                  the wrong axis -- those tiers repeat inside every line. */}
              <div className="mt-6 p-4 bg-blue-50 dark:bg-blue-950 rounded-lg">
                <div className="flex items-start gap-3">
                  <div className="text-2xl">💡</div>
                  <div>
                    <h3 className="font-semibold mb-1">
                      {isZh ? '哪个套餐适合你？' : 'Which plan is right for you?'}
                    </h3>
                    <div className="text-sm text-zinc-700 dark:text-zinc-300 space-y-1">
                      {planKindGroups.length > 1 ? (
                        planKindGroups.map(({ kind }) => (
                          <p key={kind}>
                            <strong>{planKindIcon(kind)} {planKindLabel(kind, locale)}:</strong>{' '}
                            {planKindDescription(kind, locale)}
                          </p>
                        ))
                      ) : (
                        <>
                          {planRows.find((p) => p.tier === 'free') && (
                            <p><strong>Free:</strong> Best for trying out {product.name} with basic usage</p>
                          )}
                          {planRows.find((p) => p.tier === 'pro' && !p.name.includes('Max')) && (
                            <p><strong>Pro:</strong> Ideal for individual professionals with regular usage needs</p>
                          )}
                          {planRows.find((p) => p.name.includes('Max')) && (
                            <p><strong>Max:</strong> For power users who need extended thinking and highest usage limits</p>
                          )}
                          {planRows.find((p) => p.tier === 'team') && (
                            <p><strong>Team:</strong> Perfect for teams needing collaboration and centralized billing</p>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <Separator className="my-8" />
          </>
        )}

        {isCodexQuotaModel(product.slug) && <CodexModelMeasurements locale={locale} modelSlug={product.slug} />}
        {isClaudeProQuotaModel(product.slug) && <ClaudeProQuota locale={locale} />}
        <ModelBenchmarkPanel scores={benchmarkScores} locale={locale} />

        <CodingAgentModelSection rows={codingAgentRows} locale={locale} />

        {/* FAQ — visible mirror of the FAQPage JSON-LD emitted in <head>.
            Direct, factual answers are what answer engines (GEO) extract. */}
        {!announcementLabel && pricing.faqs.length > 0 && (
          <section className="mt-8">
            <h2 className="text-2xl font-bold mb-4">
              {isZh ? `关于 ${product.name} 的常见问题` : `Frequently asked questions about ${product.name}`}
            </h2>
            <div className="space-y-4">
              {pricing.faqs.map((faq, idx) => (
                <Card key={idx}>
                  <CardContent className="pt-6">
                    <h3 className="font-semibold text-lg mb-2">{faq.question}</h3>
                    <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">{faq.answer}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}

        {guideSlug && (
          <section className="mt-8 border-y py-7">
            <p className="text-sm font-medium text-blue-600">{isZh ? '相关价格研究' : 'Related pricing research'}</p>
            <h2 className="mt-2 text-xl font-bold">{PRICING_GUIDES[guideSlug].title[isZh ? 'zh' : 'en']}</h2>
            <Link href={`/${locale}/guides/${guideSlug}`} className="mt-3 inline-flex items-center text-sm font-medium text-blue-600 hover:underline">
              {isZh ? '阅读完整指南 →' : 'Read the full guide →'}
            </Link>
          </section>
        )}

        {/* Popular A vs B comparisons involving this model — internal links to
            canonical programmatic comparison pages. */}
        {popularComparisons.length > 0 && (
          <section className="mt-8" aria-labelledby="popular-comparisons-heading">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 id="popular-comparisons-heading" className="text-2xl font-bold">
                {isZh ? '热门对比' : 'Popular Comparisons'}
              </h2>
              <Link href={`/${locale}/compare/models`} className="text-sm text-blue-600 hover:underline">
                {isZh ? '查看全部模型对比 →' : 'Browse all model comparisons →'}
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {popularComparisons.map((pair) => (
                <Link key={pair.pairSlug} href={`/${locale}/compare/models/${pair.pairSlug}`}>
                  <Card className="h-full hover:border-blue-400 hover:shadow-md transition-shadow">
                    <CardContent className="pt-5">
                      <div className="font-semibold">
                        {pair.nameA} vs {pair.nameB}
                      </div>
                      <div className="text-sm text-blue-600 mt-1">
                        {isZh ? '对比 API 价格、月费与基准 →' : 'Compare API pricing & benchmarks →'}
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Related models from the same producer — internal linking for crawl
            depth and a non-dead-end next click. */}
        {relatedModels.length > 0 && (
          <section className="mt-8">
            <h2 className="text-2xl font-bold mb-4">
              {isZh ? '同厂商相关模型' : 'Related models from the same producer'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {relatedModels.map((m) => (
                <Link key={m.slug} href={`/${locale}/models/${m.slug}`}>
                  <Card className="h-full hover:border-blue-400 hover:shadow-md transition-shadow">
                    <CardContent className="pt-6">
                      <div className="font-medium">{m.name}</div>
                      <div className="text-sm text-blue-600 mt-1">
                        {isZh ? '查看价格对比 →' : 'View pricing →'}
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

