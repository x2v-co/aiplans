import Link from 'next/link';
import type { Metadata } from 'next';
import { GitCompareArrows, ReceiptText } from 'lucide-react';
import SiteHeader from '@/components/SiteHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { getGroupedProducts } from '@/lib/grouped-products';
import { formatModelName } from '@/lib/model-names';
import { LimitedTimeOfferToggle } from '@/components/limited-time-offer';
import { applyPromoFilter, filteredListMetadata, isPromoFilter } from '@/lib/limited-time-offer';
import { buildModelsCatalogPayload } from '@/lib/models-catalog-payload';
import { buildMetadata, breadcrumbList, jsonLd, SITE_URL, type Locale } from '@/lib/seo';
import { isCatalogDirectoryModelSlug } from '@/lib/seo-index-policy';
import { ModelsCatalogGrid } from './models-catalog-grid';

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams?: Promise<{ promo?: string | string[] }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const promoFiltered = isPromoFilter((await searchParams)?.promo);
  const metadata = buildMetadata({
    locale: (locale === 'zh' ? 'zh' : 'en') as Locale,
    path: '/models',
    title: {
      en: 'General AI Model Catalog · GPT, Claude, Gemini, DeepSeek | aiplans.dev',
      zh: '通用大模型目录 · GPT、Claude、Gemini、DeepSeek | aiplans.dev',
    },
    description: {
      en: 'Browse general-purpose LLMs and reasoning models with provider, context window, benchmark signals, API channel coverage and lowest available API price.',
      zh: '浏览通用大模型与推理模型，包含供应商、上下文长度、benchmark 信号、API 渠道覆盖和最低可用 API 价格。',
    },
    noindex: promoFiltered,
  });
  // Root layout sets googleBot.index. Replace the whole robots object when
  // filtered so that flag cannot keep a noindex page eligible.
  if (!promoFiltered) return metadata;
  return { ...metadata, robots: filteredListMetadata(locale, '/models', true).robots };
}

export default async function ModelsCatalogPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams?: Promise<{ promo?: string | string[] }>;
}) {
  const { locale } = await params;
  const isZh = locale === 'zh';
  const now = new Date();
  const promoParam = (await searchParams)?.promo;
  const rawProducts = await getGroupedProducts('llm', undefined, now);
  const presentSlugs = new Set(
    rawProducts
      .filter((model) => model.versions.length > 0 || model.benchmark_arena_elo != null)
      .flatMap((model) => [model.slug, ...(model.memberSlugs ?? [])]),
  );
  const loaded = rawProducts
    .filter(
      (model) =>
        isCatalogDirectoryModelSlug(model.slug, presentSlugs) &&
        (model.versions.length > 0 || model.benchmark_arena_elo != null),
    )
    .sort((a, b) => {
      const aScore = a.benchmark_arena_elo ?? -1;
      const bScore = b.benchmark_arena_elo ?? -1;
      if (bScore !== aScore) return bScore - aScore;
      return b.versionCounts - a.versionCounts || a.name.localeCompare(b.name);
    });
  const { models, filtered: promoFiltered } = applyPromoFilter(loaded, promoParam, now);
  const featured = models.slice(0, 12);
  const payload = buildModelsCatalogPayload(models, locale, now);

  const crumbs = breadcrumbList([
    { name: isZh ? '首页' : 'Home', url: `${SITE_URL}/${locale}` },
    { name: isZh ? '通用大模型' : 'General LLMs', url: `${SITE_URL}/${locale}/models` },
  ]);
  const listJson = jsonLd({
    '@type': 'ItemList',
    name: isZh ? '通用大模型目录' : 'General AI model catalog',
    numberOfItems: models.length,
    itemListElement: featured.map((model, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: formatModelName(model.name),
      url: `${SITE_URL}/${locale}/models/${model.slug}`,
    })),
  });

  return (
    <div className="min-h-screen bg-gradient-to-b from-white to-zinc-50 dark:from-black dark:to-zinc-900">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: crumbs }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: listJson }} />
      <SiteHeader locale={locale} />
      <main className="container mx-auto px-4 py-14">
        <section className="mx-auto max-w-4xl text-center">
          <Badge variant="secondary" className="mb-4">{isZh ? '模型目录' : 'Model catalog'}</Badge>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            {isZh ? '通用大模型目录' : 'General AI model catalog'}
          </h1>
          <p className="mx-auto mt-6 max-w-3xl text-lg leading-8 text-zinc-600 dark:text-zinc-400">
            {isZh
              ? '浏览 GPT、Claude、Gemini、DeepSeek、Qwen 等通用 LLM 与推理模型。这里是目录入口；需要横向比较或找最低 API 价格时，再进入对比与价格页面。'
              : 'Browse general-purpose LLMs and reasoning models such as GPT, Claude, Gemini, DeepSeek and Qwen. This is the catalog entry; use compare and pricing pages when you need side-by-side analysis or the cheapest API channel.'}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href={`/${locale}/compare/models`}>
              <Button size="lg" className="gap-2">
                <GitCompareArrows className="h-4 w-4" />
                {isZh ? '对比通用模型' : 'Compare LLMs'}
              </Button>
            </Link>
            <Link href={`/${locale}/api-pricing`}>
              <Button size="lg" variant="outline" className="gap-2">
                <ReceiptText className="h-4 w-4" />
                {isZh ? '查看 API 价格' : 'API pricing'}
              </Button>
            </Link>
          </div>
        </section>

        <section className="mt-14 grid gap-4 sm:grid-cols-3">
          <Card><CardContent className="p-5"><div className="text-3xl font-bold">{models.length}</div><div className="mt-1 text-sm text-zinc-500">{isZh ? '可浏览模型' : 'cataloged models'}</div></CardContent></Card>
          <Card><CardContent className="p-5"><div className="text-3xl font-bold">{models.filter((model) => model.versions.length > 0).length}</div><div className="mt-1 text-sm text-zinc-500">{isZh ? '有 API 渠道价格' : 'with API channel prices'}</div></CardContent></Card>
          <Card><CardContent className="p-5"><div className="text-3xl font-bold">{models.filter((model) => model.benchmark_arena_elo != null).length}</div><div className="mt-1 text-sm text-zinc-500">{isZh ? '有 benchmark 信号' : 'with benchmark signals'}</div></CardContent></Card>
        </section>

        <section className="mt-12" aria-labelledby="general-models-heading">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="general-models-heading" className="text-2xl font-bold">{isZh ? '通用模型列表' : 'General model list'}</h2>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                {isZh ? '按 benchmark 信号、渠道覆盖和模型名称排序。点击任意模型查看完整渠道价格、套餐和详情。' : 'Sorted by benchmark signal, channel coverage and model name. Open any model for full channel pricing, plans and details.'}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <LimitedTimeOfferToggle locale={locale} path="/models" active={promoFiltered} />
              <Badge variant="outline">{models.length}</Badge>
            </div>
          </div>

          <ModelsCatalogGrid payload={payload} locale={locale} />
        </section>
      </main>
    </div>
  );
}
