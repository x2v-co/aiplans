import { isGluedModelSlug } from './glued-model-slug';
import { canonicalModelSlug, isDuplicateModelSlug, JUNK_MODEL_SLUGS } from './duplicate-model-slugs';
import { selectIndexablePlanComparisons, type PlanComparisonCandidate } from './search-indexing';
import { publicModelDescription } from './public-catalog-copy';

/** Counts include only finite, nonnegative prices. Zero is a real free price.
 * API/usage rows must be available; contact-sales plans do not have a price.
 */
export interface SeoIndexFacts extends PlanComparisonCandidate {
  description: string | null;
  api_price_count: number;
  priced_plan_count: number;
  usage_price_count: number;
  priced_subscription_count: number;
  priced_subscription_provider_count: number;
  available_api_count: number;
  /** True when the only available priced API channel is OpenRouter (aggregator-only). */
  openrouter_only_api?: boolean;
  active: boolean;
  is_llm: boolean;
}

/** OpenRouter `~vendor/model-latest` auto-routing endpoints, stored as
 * `~vendor-model-latest`. They are not models: each one renders the same
 * prices and title as the concrete model it currently routes to (for example
 * `~deepseek-deepseek-v4-flash-latest` vs `deepseek-v4-flash`), so indexing
 * them publishes duplicate pages. Flagship and compare discovery already skip
 * them; the sitemap and robots tag do too. The pages stay reachable.
 */
export function isRouterAliasSlug(slug: string): boolean {
  return slug.startsWith('~');
}

/** Batch-API variants (`openai-gpt-5-2-batch`, `claude-opus-5:batch`,
 * `gpt-5.2-(batch)`). Each page repeats its base model's page with the batch
 * discount applied (~97% identical text in the 2026-11 audit; 76 of the 81 in
 * the sitemap had a base model page), so Google files them as near-duplicates.
 * They are noindex, follow and out of the sitemap; the pages stay reachable.
 */
export function isBatchVariantSlug(slug: string): boolean {
  return /(?:[-:]batch|-\(batch\))$/i.test(slug);
}

/** AI Studio anchor text (`link`) glued to known Gemini model suffixes.
 * These stored rows duplicate real models. Keep their pages reachable, but
 * exclude them from the model sitemap and mark them noindex, follow.
 */
export function isGeminiAnchorSlug(slug: string): boolean {
  return /^gemini-.+-(?:lite|preview|transcribe|flash|argon|carbon|hydrogen|neon)link$/i.test(slug);
}

/** Malformed scraper artifacts (glued names, Gemini `*link` anchor suffixes,
 * and manually blocklisted junk slugs) that should not surface in directory or
 * provider model listings.
 */
export function isMalformedOrJunkModelSlug(slug: string | null | undefined): boolean {
  if (!slug) return true;
  return isGluedModelSlug(slug) || isGeminiAnchorSlug(slug) || JUNK_MODEL_SLUGS.has(slug);
}

/** True when a model slug belongs in the general `/models` browse directory:
 * excludes malformed/junk slugs, OpenRouter `~` aliases, `-batch` variants, and
 * non-canonical duplicate rows (provided the canonical target is present in the
 * directory, when `presentSlugs` is supplied) so internal links target canonical,
 * indexable model pages without hiding unmerged standalone models.
 */
export function isCatalogDirectoryModelSlug(
  slug: string | null | undefined,
  presentSlugs?: ReadonlySet<string>,
): boolean {
  if (!slug || isMalformedOrJunkModelSlug(slug)) return false;
  if (isRouterAliasSlug(slug) || isBatchVariantSlug(slug)) return false;
  if (isDuplicateModelSlug(slug)) {
    return presentSlugs ? !presentSlugs.has(canonicalModelSlug(slug)) : false;
  }
  return true;
}

/** Canonical path segment for a model page. Batch variants are noindex and
 * keep a self canonical: noindex plus a canonical pointing at another
 * (also noindex) batch row would send Google mixed signals.
 */
export function modelCanonicalSlug(slug: string): string {
  return isBatchVariantSlug(slug) ? slug : canonicalModelSlug(slug);
}

export function hasModelPriceData(facts: SeoIndexFacts): boolean {
  return facts.api_price_count > 0 || facts.priced_plan_count > 0 || facts.usage_price_count > 0;
}

/** Generated names, specifications and FAQ templates are not independent prose. */
export function isLowValueModel(facts: SeoIndexFacts): boolean {
  return !hasModelPriceData(facts) && !publicModelDescription(facts.description);
}

/** Aggregator-only (single OpenRouter channel, no plans, no usage prices, no authored description)
 * pages stay reachable and indexable, but are omitted from the sitemap so crawl budget
 * concentrates on multi-channel comparisons, official prices, plans, and original benchmarks.
 */
export function isSitemapLowValueAggregatorModel(facts: SeoIndexFacts): boolean {
  return Boolean(facts.openrouter_only_api)
    && facts.priced_plan_count === 0
    && facts.usage_price_count === 0
    && !publicModelDescription(facts.description);
}

/** /compare/plans/[model] compares subscriptions for ONE model, not a model pair.
 * There is no independently authored comparison text in this route. Require two
 * priced subscriptions from two vendors; same-vendor tier permutations add no
 * independent comparison. Unknown/contact-sales prices cannot establish value.
 * Curated /compare/models, /compare/video-models and the plan directory are
 * separate, substantive overview pages and are not subject to this detail rule.
 */
export function isLowValuePlanComparison(facts: SeoIndexFacts): boolean {
  return facts.priced_subscription_count < 2 || facts.priced_subscription_provider_count < 2;
}

/** Allowlisted comparisons keep every rule except the >= 2 vendors one. */
export function isLowValueAllowlistedComparison(facts: SeoIndexFacts): boolean {
  return facts.priced_subscription_count < 2;
}

export function selectSeoModels<T extends SeoIndexFacts>(rows: T[], applyPolicy = true): T[] {
  // Keep the previous 2,000-model cap and candidate set, applying quality after
  // the cap so the report reproduces the old sitemap's limit on the same rows.
  return rows.filter(row => row.active && row.is_llm && row.available_api_count > 0)
    .slice(0, 2000)
    .filter(row => !isGluedModelSlug(row.slug) && (!applyPolicy
      || (isCatalogDirectoryModelSlug(row.slug)
        && !isLowValueModel(row)
        && !isSitemapLowValueAggregatorModel(row))));
}

/**
 * Older series members that selectIndexablePlanComparisons collapses into the
 * newest release, but that carried real Search demand on their own name: the
 * 2026-10-05..10-29 GSC page export shows 12-44 impressions each while they
 * were indexable, and each lists 6-8 priced plans from several vendors. Keep the
 * list short and evidence-based. Entries are curated by hand, so they skip
 * only the >= 2 vendors rule (Gemini tiers are all sold by Google, so
 * priced_subscription_provider_count is 1 in production); they still need to be
 * an active LLM with >= 2 plans and >= 2 priced subscriptions. The layout's
 * robots tag and the sitemap both read selectSeoComparisons, so they agree.
 */
export const SEO_COMPARISON_ALLOWLIST: ReadonlySet<string> = new Set([
  'gemini-3-pro',
  'gemini-2.5-pro',
  'gemini-3.1-pro',
  'gemini-nano-banana-2.1',
]);

export function selectSeoComparisons<T extends SeoIndexFacts>(rows: T[], applyPolicy = true): T[] {
  const candidates = rows.filter(row => row.active && row.is_llm);
  const selected = selectIndexablePlanComparisons(candidates);
  const seen = new Set(selected.map(row => row.slug));
  const allowlisted = candidates.filter(row => SEO_COMPARISON_ALLOWLIST.has(row.slug)
    && !seen.has(row.slug) && row.plan_count >= 2);
  return [...selected, ...allowlisted]
    .filter(row => !isGluedModelSlug(row.slug) && (!applyPolicy || !(SEO_COMPARISON_ALLOWLIST.has(row.slug)
      ? isLowValueAllowlistedComparison(row) : isLowValuePlanComparison(row))));
}

export function modelShouldIndex(row: SeoIndexFacts): boolean {
  // Duplicate rows keep their robots tag (they declare rel=canonical instead;
  // noindex + a cross-page canonical sends mixed signals). Junk rows, batch
  // variants and Gemini anchor artifacts are noindex.
  return row.active && !isGluedModelSlug(row.slug) && !isRouterAliasSlug(row.slug)
    && !isBatchVariantSlug(row.slug) && !isGeminiAnchorSlug(row.slug)
    && !JUNK_MODEL_SLUGS.has(row.slug) && !isLowValueModel(row);
}

/** Non-indexable /compare/plans pages should not stay as 200 noindex.
 * Hand crawlers to the model page when that page is indexable, otherwise to
 * the comparison index. Legacy table redirects still win when they match.
 */
export function compareSeoFallback(locale: string, slug: string, catalog: SeoIndexFacts[]): string | null {
  const loc = locale === 'zh' ? 'zh' : 'en';
  if (selectSeoComparisons(catalog).some(row => row.slug === slug)) return null;
  const facts = catalog.find(row => row.slug === slug);
  if (facts && modelShouldIndex(facts)) {
    return `/${loc}/models/${encodeURIComponent(slug)}`;
  }
  return `/${loc}/compare/plans`;
}
