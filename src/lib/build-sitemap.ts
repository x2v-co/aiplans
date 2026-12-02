import { currentPlanCondition } from './plan-lifecycle-query';
import { AI_VERTICAL_CATALOG } from '@/lib/ai-vertical-catalog';
import { modelLifecycleStatus } from '@/lib/model-shutdown';
import { MetadataRoute } from 'next';
import { isIndexableVerticalDbSlug } from '@/lib/vertical-model-aliases';
import type { AiCatalogKind } from '@/lib/ai-vertical-catalog';
import { sql } from '@/lib/db';
import { selectSeoModels, selectSeoComparisons } from '@/lib/seo-index-policy';
import type { SeoIndexRow } from '@/lib/seo-index-data';
import { getSeoIndexCatalog } from '@/lib/seo-index-data';
import { STATIC_PATHS, resolveStaticLastmod, type ChangeFrequency } from '@/lib/sitemap-static-paths';
import { getVerifiedQuotaEstimates } from '@/lib/quota/data';
import { quotaChanges } from '@/lib/quota/estimates';
import { getGroupedProducts, type GroupedProduct } from '@/lib/grouped-products';
import { generateWhitelistModelPairs } from '@/lib/compare-model-pairs';
import { generateWhitelistProviderPairs } from '@/lib/compare-provider-pairs';
import { getPlans, type ListedPlan } from '@/lib/plans';
import { generateWhitelistPlanPairs } from '@/lib/compare-plan-pairs';

const BASE_URL = 'https://aiplans.dev';
const LOCALES = ['en', 'zh'] as const;

interface UrlEntry {
  url: string;
  lastModified?: Date;
  changeFrequency: ChangeFrequency;
  priority: number;
}

/** Newest catalog write, including superseding a plan (which changes listings). */
async function latestDataUpdate(): Promise<Date | string | null> {
  try {
    const [row] = await sql<Array<{ updated_at: Date | string | null }>>`
      SELECT GREATEST(
        (SELECT max(updated_at) FROM api_channel_prices),
        (SELECT max(updated_at) FROM models),
        (SELECT max(updated_at) FROM plans),
        (SELECT max(updated_at) FROM providers)
      ) AS updated_at
    `;
    return row?.updated_at ?? null;
  } catch (err) {
    console.error('sitemap: failed to query latest data update', err);
    return null;
  }
}

function latestPairLastModified(
  slugA: string,
  slugB: string,
  updatedBySlug: ReadonlyMap<string, Date>,
  fallbackA: string | null | undefined,
  fallbackB: string | null | undefined,
  defaultDate: Date,
): Date {
  const candidates = [
    updatedBySlug.get(slugA),
    updatedBySlug.get(slugB),
    fallbackA ? new Date(fallbackA) : null,
    fallbackB ? new Date(fallbackB) : null,
  ].filter((d): d is Date => Boolean(d && Number.isFinite(d.getTime())));

  if (candidates.length === 0) return defaultDate;
  return candidates.reduce((latest, current) => (current.getTime() > latest.getTime() ? current : latest));
}

// The read-only report can reproduce the previous candidate set on the same data.
export async function buildSitemap(
  applyIndexPolicy = true,
  catalogRows?: SeoIndexRow[],
  strict = false,
  groupedProductsRows?: GroupedProduct[],
  plansRows?: ListedPlan[],
): Promise<MetadataRoute.Sitemap> {
  const urls: UrlEntry[] = [];
  const now = new Date();
  const [quotaEstimates, dataUpdatedAt] = await Promise.all([getVerifiedQuotaEstimates(), latestDataUpdate()]);
  const hasQuotaHistory = quotaChanges(quotaEstimates).length > 0;

  // Locale roots and static paths × all locales. lastmod is the page's real
  // last change (see sitemap-static-paths.ts), not the request time.
  for (const locale of LOCALES) {
    for (const { path, priority, changefreq, lastmod } of STATIC_PATHS) {
      // Match the history page's noindex policy until a reviewed revision exists.
      if (path === '/quota-changes' && !hasQuotaHistory) continue;
      const lastModified = resolveStaticLastmod(lastmod, { dataUpdatedAt, catalog: AI_VERTICAL_CATALOG, now });
      urls.push({
        url: `${BASE_URL}/${locale}${path}`,
        ...(lastModified ? { lastModified } : {}),
        changeFrequency: changefreq,
        priority,
      });
    }
  }
  // Provider pages have useful content with plans or available API pricing.
  const providerUpdatedBySlug = new Map<string, Date>();
  try {
    const providers = await sql<Array<{ slug: string | null; updated_at: Date | string | null }>>`
      SELECT slug, updated_at FROM providers
      WHERE EXISTS (SELECT 1 FROM plans WHERE plans.provider_id = providers.id AND ${currentPlanCondition()})
         OR EXISTS (SELECT 1 FROM api_channel_prices cp WHERE cp.provider_id = providers.id AND cp.is_available = true
           AND EXISTS (SELECT 1 FROM models m WHERE m.id = cp.model_id
             AND (m.shutdown_date IS NULL OR m.shutdown_date > (now() AT TIME ZONE 'UTC')::date)))
      ORDER BY priority ASC NULLS LAST
    `;
    for (const p of providers) {
      if (!p.slug) continue;
      const lastMod = p.updated_at ? new Date(p.updated_at) : now;
      if (p.updated_at && Number.isFinite(lastMod.getTime())) {
        providerUpdatedBySlug.set(p.slug, lastMod);
      }
      for (const locale of LOCALES) {
        urls.push({
          url: `${BASE_URL}/${locale}/providers/${p.slug}`,
          lastModified: lastMod,
          changeFrequency: 'weekly',
          priority: 0.8,
        });
      }
    }
  } catch (err) {
    if (strict) throw err;
    console.error('sitemap: failed to query providers', err);
  }

  for (const item of AI_VERTICAL_CATALOG.filter(i => ['video-model', 'music-model', 'world-model', 'decision-model', 'voice-model', 'image-model', 'embedding-model', 'rerank-model'].includes(i.kind) && i.slug
    && modelLifecycleStatus(i.shutdownDate) !== 'retired')) {
    for (const locale of LOCALES) urls.push({ url: `${BASE_URL}/${locale}/${item.kind}s/${item.slug}`,
      lastModified: item.verifiedAt ? new Date(item.verifiedAt) : now, changeFrequency: 'weekly', priority: 0.68 });
  }

  // Shared facts and pure policy also drive generateMetadata on detail pages.
  const updatedBySlug = new Map<string, Date>();
  try {
    const catalog = catalogRows ?? await getSeoIndexCatalog();
    for (const row of catalog) {
      if (row.updated_at) {
        const dt = new Date(row.updated_at);
        if (Number.isFinite(dt.getTime())) updatedBySlug.set(row.slug, dt);
      }
    }
    for (const m of selectSeoModels(catalog, applyIndexPolicy)) {
      const lastMod = m.updated_at ? new Date(m.updated_at) : now;
      for (const locale of LOCALES) {
        urls.push({ url: `${BASE_URL}/${locale}/models/${m.slug}`,
          lastModified: lastMod, changeFrequency: 'weekly', priority: 0.7 });
      }
    }
    for (const m of selectSeoComparisons(catalog, applyIndexPolicy)) {
      const lastMod = m.updated_at ? new Date(m.updated_at) : now;
      for (const locale of LOCALES) {
        urls.push({ url: `${BASE_URL}/${locale}/compare/plans/${m.slug}`,
          lastModified: lastMod, changeFrequency: 'weekly', priority: 0.6 });
      }
    }
  } catch (err) {
    if (strict) throw err;
    console.error('sitemap: failed to query SEO index catalog', err);
  }

  // Programmatic high-intent A vs B model & provider comparison pages (canonical alphabetical pairs).
  try {
    const products = groupedProductsRows ?? await getGroupedProducts('llm', undefined, now);
    const pairs = generateWhitelistModelPairs(products);
    const fallbackDate = dataUpdatedAt ? new Date(dataUpdatedAt) : now;
    for (const pair of pairs) {
      const lastMod = latestPairLastModified(
        pair.slugA,
        pair.slugB,
        updatedBySlug,
        pair.modelA.released_at ?? pair.modelA.created_at,
        pair.modelB.released_at ?? pair.modelB.created_at,
        fallbackDate,
      );
      for (const locale of LOCALES) {
        urls.push({
          url: `${BASE_URL}/${locale}/compare/models/${pair.pairSlug}`,
          lastModified: lastMod,
          changeFrequency: 'weekly',
          priority: 0.72,
        });
      }
    }

    const providerPairs = generateWhitelistProviderPairs(products);
    for (const pair of providerPairs) {
      const lastMod = latestPairLastModified(
        pair.slugA,
        pair.slugB,
        providerUpdatedBySlug,
        typeof pair.providerA.provider.last_verified === 'string'
          ? pair.providerA.provider.last_verified
          : pair.providerA.provider.last_verified instanceof Date
            ? pair.providerA.provider.last_verified.toISOString()
            : null,
        typeof pair.providerB.provider.last_verified === 'string'
          ? pair.providerB.provider.last_verified
          : pair.providerB.provider.last_verified instanceof Date
            ? pair.providerB.provider.last_verified.toISOString()
            : null,
        fallbackDate,
      );
      for (const locale of LOCALES) {
        urls.push({
          url: `${BASE_URL}/${locale}/compare/providers/${pair.pairSlug}`,
          lastModified: lastMod,
          changeFrequency: 'weekly',
          priority: 0.74,
        });
      }
    }
  } catch (err) {
    if (strict) throw err;
    console.error('sitemap: failed to build model/provider comparison pair URLs', err);
  }

  // Programmatic high-intent subscription plan A vs B comparison pages.
  try {
    const plans = plansRows ?? await getPlans({ includeModels: true });
    const planPairs = generateWhitelistPlanPairs(plans);
    const fallbackDate = dataUpdatedAt ? new Date(dataUpdatedAt) : now;
    for (const pair of planPairs) {
      const updatedA = typeof pair.planA.updated_at === 'string' || pair.planA.updated_at instanceof Date
        ? new Date(pair.planA.updated_at)
        : null;
      const updatedB = typeof pair.planB.updated_at === 'string' || pair.planB.updated_at instanceof Date
        ? new Date(pair.planB.updated_at)
        : null;
      const validDates = [updatedA, updatedB].filter(
        (d): d is Date => Boolean(d && Number.isFinite(d.getTime())),
      );
      const lastMod = validDates.length > 0
        ? validDates.reduce((latest, cur) => (cur.getTime() > latest.getTime() ? cur : latest))
        : fallbackDate;
      for (const locale of LOCALES) {
        urls.push({
          url: `${BASE_URL}/${locale}/compare/subscriptions/${pair.pairSlug}`,
          lastModified: lastMod,
          changeFrequency: 'weekly',
          priority: 0.74,
        });
      }
    }
  } catch (err) {
    if (strict) throw err;
    console.error('sitemap: failed to build subscription comparison pair URLs', err);
  }

  // Keep active DB-only vertical detail URLs alongside the audited catalog.
  try {
    const extras = await sql<Array<{
      slug: string | null;
      model_category: string | null;
      updated_at: Date | string | null;
    }>>`
      SELECT slug, model_category, updated_at
      FROM models
      WHERE (shutdown_date IS NULL OR shutdown_date > (now() AT TIME ZONE 'UTC')::date)
        AND model_category IN ('video', 'music', 'world')
      ORDER BY updated_at DESC NULLS LAST
    `;
    const auditedSlugs = new Set(AI_VERTICAL_CATALOG.map(item => item.slug));
    // Only slugs whose detail route returns 200: Arena benchmark rows
    // (arena-t2v-*) and DB-only world models 404, aliases redirect.
    for (const row of extras.filter(row => row.slug && row.model_category && !auditedSlugs.has(row.slug)
      && isIndexableVerticalDbSlug(`${row.model_category}-model` as AiCatalogKind, row.slug))) {
      for (const locale of LOCALES) urls.push({ url: `${BASE_URL}/${locale}/${row.model_category}-models/${row.slug}`,
        lastModified: row.updated_at ? new Date(row.updated_at) : now, changeFrequency: 'weekly', priority: 0.68 });
    }
  } catch (error) { if (strict) throw error; console.error('sitemap: failed to query extra vertical models', error); }

  return urls;
}
