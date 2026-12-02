import { getApiPricingSeoData } from "@/lib/pricing-seo-data";
import { buildApiPricingSeo } from "@/lib/pricing-seo";
import { getActiveCouponMap } from "@/lib/coupons";
import { applyPromoFilter, filteredListMetadata } from "@/lib/limited-time-offer";
import { breadcrumbList, faqPage, jsonLd, SITE_URL, type Locale } from "@/lib/seo";
import type { Metadata } from "next";
import { computeApiPricingStats } from "@/lib/api-pricing-copy";
import ApiPricingView from "./api-pricing-view";
import { ToolApiPricingSection } from "@/components/tool-api-pricing-section";
import { FeaturedProviderPairs } from "@/components/featured-provider-pairs";
import { getCachedWhitelistProviderPairs } from "@/lib/compare-provider-pairs-cache";
import { buildApiPricingPayload } from "@/lib/api-pricing-payload";
import { getServerAffiliateConfig } from "@/lib/affiliate-links";

/**
 * Server component. The whole page used to be a client component that fetched
 * /api/products/grouped in an effect, so crawlers received a spinner and not one
 * model name — on the page CLAUDE.md calls the site's core SEO surface. Querying
 * here puts all ~320 models and their channel prices in the served HTML.
 *
 * The interactive parts (search, sort, filters) live in api-pricing-view.tsx and
 * are unchanged; only where the data comes from moved. The view receives a
 * trimmed payload (lib/api-pricing-payload.ts): every client-component prop is
 * serialized into the HTML as RSC flight data, and the untrimmed catalog made
 * this page 3.8 MB.
 */
export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ promo?: string | string[] }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const { promo } = await searchParams;
  const { filtered } = applyPromoFilter([], promo);
  return filteredListMetadata(locale, '/api-pricing', filtered);
}

export default async function ApiPricingPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    q?: string;
    sort?: string;
    order?: string;
    china?: string;
    region?: string;
    channel?: string;
    promo?: string | string[];
  }>;
}) {
  const { locale } = await params;
  const { q, sort, order, china, region, channel, promo } = await searchParams;
  const now = new Date();
  const [{ products, updatedAt }, couponByProvider, featuredProviderPairs] = await Promise.all([
    getApiPricingSeoData(),
    getActiveCouponMap('api'),
    getCachedWhitelistProviderPairs(9),
  ]);
  const { models: listedProducts, filtered: promoOnly } = applyPromoFilter(products, promo, now);

  // The capability cards on /compare/plans deep-link here (Arena ranking,
  // longest context, cheapest, China-reachable). Validate whitelist-style so
  // an arbitrary query string can't put the sort select in an unknown state.
  const initialFilters = {
    ...(sort && ["price", "name", "elo", "latest", "context"].includes(sort)
      ? { sortBy: sort as "price" | "name" | "elo" | "latest" | "context" }
      : {}),
    ...(order && ["asc", "desc"].includes(order) ? { sortOrder: order as "asc" | "desc" } : {}),
    ...(locale === "zh" && china === "1" ? { chinaAccessOnly: true } : {}),
    ...(region && ["global", "china"].includes(region)
      ? { regionFilter: region as "global" | "china" }
      : {}),
    ...(channel && ["official", "cloud", "aggregator", "reseller"].includes(channel)
      ? { channelTypeFilter: channel as "official" | "cloud" | "aggregator" | "reseller" }
      : {}),
  };

  // Data-driven FAQ + stats, shared between the visible section and the JSON-LD.
  const loc = (locale === "zh" ? "zh" : "en") as Locale;
  const stats = computeApiPricingStats(listedProducts);
  const copy = buildApiPricingSeo(listedProducts, updatedAt, loc);
  const faqs = copy.faqs;

  const crumbs = breadcrumbList([
    { name: loc === "zh" ? "首页" : "Home", url: `${SITE_URL}/${locale}` },
    { name: loc === "zh" ? "API 价格对比" : "API pricing", url: `${SITE_URL}/${locale}/api-pricing` },
  ]);

  // ItemList of the models shown on this category page. ListItems point at the
  // per-model pages (which carry the full Product/Offer graph), so this is a
  // compact collection-page index rather than ~320 duplicated Product blobs.
  const itemList = jsonLd({
    "@type": "ItemList",
    name:
      loc === "zh"
        ? "AI 模型 API 价格一览"
        : "AI model API price list",
    numberOfItems: listedProducts.length,
    itemListElement: listedProducts.map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${SITE_URL}/${locale}/models/${p.slug}`,
      name: p.name,
    })),
  });

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: crumbs }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: itemList }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqPage(faqs) }} />
      <ApiPricingView
        locale={locale}
        payload={buildApiPricingPayload(listedProducts)}
        initialQuery={q}
        initialFilters={initialFilters}
        stats={stats}
        copy={copy}
        faqs={faqs}
        couponByProvider={couponByProvider}
        promoOnly={promoOnly}
        requestedAt={now.toISOString()}
        affiliateConfig={getServerAffiliateConfig()}
      />
      <ToolApiPricingSection locale={locale} />
      {featuredProviderPairs.length > 0 && (
        <div className="container mx-auto max-w-6xl px-4 pb-12">
          <FeaturedProviderPairs locale={locale} pairs={featuredProviderPairs} className="mt-2" />
        </div>
      )}
    </>
  );
}

