import { NonLlmFacts } from '@/components/non-llm-catalog';
import { modelLifecycleStatus, modelShutdownNotice } from '@/lib/model-shutdown';
import { AuditedPricingFacts } from '@/components/audited-catalog';
import Image from 'next/image';
import { WorldModelFacts, WorldModelTiers } from '@/components/world-model-catalog';
import Link from 'next/link';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import SiteHeader from '@/components/SiteHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { AiCatalogKind } from '@/lib/ai-vertical-catalog';
import type { VerticalModelDetail } from '@/lib/vertical-model-detail';
import ModelBenchmarkPanel from '@/components/model-benchmark-panel';
import { verticalKindPath } from '@/lib/vertical-model-detail';
import { getVerticalProviderLogo } from '@/lib/vertical-provider-logos';
import { PlanCoverage } from '@/components/plan-coverage';
import { AFFILIATE_LINK_REL, affiliateDisclosureText, resolveOutboundLink } from '@/lib/affiliate-links';
import { outboundChannelDataset } from '@/lib/funnel-analytics';
import { labelNonLlmPriceKey } from '@/lib/non-llm-price-labels';
import { localizedCatalogNotes } from '@/lib/model-description-locale';
import { FormattedCatalogNotes, PricingSummaryList } from '@/components/pricing-facts-layout';

function formatMoney(value: number | null, currency: string | null): string {
  if (value == null) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency || 'USD',
    maximumFractionDigits: value < 1 ? 4 : 2,
  }).format(value);
}

export default function VerticalModelDetailPage({
  locale,
  kind,
  detail,
}: {
  locale: string;
  kind: AiCatalogKind;
  detail: VerticalModelDetail;
}) {
  const isZh = locale === 'zh';
  const { item, plans, usagePrices, benchmarks } = detail;
  const catalogNote = localizedCatalogNotes(item, locale);
  const parentPath = verticalKindPath(kind);
  const providerSlug = item.providerSlug ?? item.provider.toLowerCase().replace(/\/.*$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const providerLogo = item.providerLogoUrl ?? getVerticalProviderLogo(providerSlug);
  const outbound = resolveOutboundLink(item.url, providerSlug);
  const factsHandlesCatalogNote = ['video-model', 'music-model', 'decision-model', 'embedding-model', 'rerank-model', 'voice-model', 'image-model'].includes(kind);

  return (
    <div className="min-h-screen bg-gradient-to-b from-white to-zinc-50 dark:from-black dark:to-zinc-900">
      <SiteHeader locale={locale} />
      <main className="container mx-auto overflow-x-clip px-4 py-10">
        <Link href={`/${locale}/${parentPath}`} className="inline-flex items-center gap-2 text-sm text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100">
          <ArrowLeft className="h-4 w-4" />
          {isZh ? '返回列表' : 'Back to list'}
        </Link>

        <section className="mt-8 grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="min-w-0">
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary">{item.modelCategory}</Badge>
              <Badge variant={item.status === 'available' ? 'secondary' : 'outline'} className={item.status === 'discontinued' ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300' : undefined}>{item.status}</Badge>
              <Badge variant="outline">{item.pricingConfidence}</Badge>
            </div>
            <div className="mt-4 flex items-center gap-4">
              {providerLogo && <Image src={providerLogo} alt="" width={56} height={56} className="h-14 w-14 rounded-2xl object-contain" />}
              <div>
                <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{item.name}</h1>
                <p className="mt-2 text-lg text-zinc-600 dark:text-zinc-400">{item.provider}</p>
              </div>
            </div>
            <p className="mt-6 max-w-3xl leading-8 text-zinc-700 dark:text-zinc-300">{item.bestFor}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              {outbound && (
                <a
                  href={outbound.href}
                  target="_blank"
                  rel={outbound.affiliate ? AFFILIATE_LINK_REL : 'noreferrer'}
                  {...outboundChannelDataset({
                    channelSlug: providerSlug,
                    channelType: 'official',
                    modelSlug: item.slug,
                  })}
                >
                  <Button className="gap-2">
                    {outbound.affiliate
                      ? (isZh ? '前往官网（联盟链接）' : 'Visit website (affiliate link)')
                      : (isZh ? '打开官方页面' : 'Open official page')}
                    <ExternalLink className="h-4 w-4" />
                  </Button>
                </a>
              )}
              {item.sourceUrls?.map((source) => (
                <a key={source.url} href={source.url} target="_blank" rel="noreferrer">
                  <Button variant="outline" className="gap-2">
                    {source.label}
                    <ExternalLink className="h-4 w-4" />
                  </Button>
                </a>
              ))}
            </div>
            {outbound?.affiliate && (
              <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
                {affiliateDisclosureText(locale)}{' '}
                <Link href={`/${locale}/disclosure`} className="underline">{isZh ? '披露说明' : 'Disclosure'}</Link>
              </p>
            )}
          </div>

          <Card className="min-w-0 gap-4 py-5">
            <CardHeader className="pb-0">
              <CardTitle className="text-base">{isZh ? '数据口径' : 'Data basis'}</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800/80">
              <div className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0">
                <div className="shrink-0 text-zinc-500 dark:text-zinc-400">{isZh ? '输入 → 输出' : 'Input → Output'}</div>
                <div className="text-right font-medium text-zinc-900 dark:text-zinc-100">{item.inputModalities?.join(', ') || (kind === 'world-model' ? '—' : '')} → {item.outputModalities?.join(', ') || (kind === 'world-model' ? '—' : '')}</div>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-2.5">
                <div className="shrink-0 text-zinc-500 dark:text-zinc-400">{isZh ? '计价单位' : 'Pricing unit'}</div>
                <div className="text-right font-medium text-zinc-900 dark:text-zinc-100">{labelNonLlmPriceKey(item.pricingUnit ?? item.unit ?? '', locale)}</div>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <div className="shrink-0 text-zinc-500 dark:text-zinc-400">{isZh ? '访问方式' : 'Access'}</div>
                <div className="flex flex-wrap justify-end gap-1.5">
                  {item.access?.map((access) => <Badge key={access} variant="secondary">{access}</Badge>)}
                </div>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-2.5 last:pb-0">
                <div className="shrink-0 text-zinc-500 dark:text-zinc-400">{isZh ? '最后核验' : 'Last verified'}</div>
                <div className="text-right font-medium tabular-nums text-zinc-900 dark:text-zinc-100">{(kind === 'world-model' ? item.verifiedAt : item.lastVerified) ?? '—'}</div>
              </div>
            </CardContent>
          </Card>
        </section>

        {item.shutdownDate && modelShutdownNotice(item.shutdownDate, locale) && (
          <div role="note" className="mt-8 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
            <p>
              {modelLifecycleStatus(item.shutdownDate) === 'retired'
                ? (isZh ? `已于 ${item.shutdownDate} 退役` : `Retired on ${item.shutdownDate}`)
                : (isZh ? `将于 ${item.shutdownDate} 退役` : `Retiring on ${item.shutdownDate}`)}
              {item.replacementModel ? (isZh ? `。推荐替代：${item.replacementModel}` : `. Recommended replacement: ${item.replacementModel}`) : ''}
            </p>
            {item.deprecationSourceUrl && (
              <a href={item.deprecationSourceUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm underline">
                {isZh ? '弃用公告' : 'Deprecation announcement'}
              </a>
            )}
          </div>
        )}

        {['video-model', 'music-model', 'decision-model', 'embedding-model', 'rerank-model'].includes(kind) && <AuditedPricingFacts item={item} locale={locale} />}

        {['voice-model', 'image-model'].includes(kind) && <NonLlmFacts item={item} locale={locale} />}

        {kind === 'world-model' && <WorldModelFacts item={item} locale={locale} />}

        <section className="mt-8">
          {benchmarks.length > 0 ? (
            <ModelBenchmarkPanel scores={benchmarks} locale={locale} />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-zinc-200 bg-zinc-50/60 px-5 py-3.5 text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/30 dark:text-zinc-400">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">{isZh ? '模型效果 Benchmark' : 'Model performance benchmarks'}</span>
              <span>
                {isZh
                  ? '暂无可审计的公开 benchmark 分数（Video 优先接入 VBench / VBench++）。'
                  : 'No audited public benchmark score yet (video models prioritize VBench / VBench++).'}
              </span>
            </div>
          )}
        </section>

        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <Card className="min-w-0 gap-4 py-5">
            <CardHeader className="pb-0">
              <CardTitle className="text-base">{isZh ? '能力标签' : 'Capabilities'}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {kind === 'world-model' && item.capabilities.length === 0 && '—'}
                {item.capabilities.map((capability) => (
                  <Badge key={capability} variant="secondary" className="px-2.5 py-1 text-xs">
                    {capability}
                  </Badge>
                ))}
              </div>
              {!factsHandlesCatalogNote && catalogNote && (
                <FormattedCatalogNotes note={catalogNote} locale={locale} />
              )}
            </CardContent>
          </Card>

          <Card className="min-w-0 gap-4 py-5">
            <CardHeader className="pb-0">
              <CardTitle className="text-base">{isZh ? '价格与套餐状态' : 'Pricing and plans status'}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-zinc-700 dark:text-zinc-300">
              <PricingSummaryList pricing={item.pricing} />
              <p className="text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                {isZh
                  ? '说明：多模态模型的计费可能是秒、次、积分、分钟、套餐额度或企业合同，不会强行换算成 token 价格。只有来源可验证时才写入结构化行。'
                  : 'Note: multimodal pricing can be seconds, generations, credits, minutes, plan allowances or enterprise contracts. It is not forced into token pricing; only verified source-backed rows appear below.'}
              </p>
            </CardContent>
          </Card>
        </section>

        {kind === 'world-model' ? <WorldModelTiers item={item} locale={locale} /> : (
          usagePrices.length === 0 && plans.length === 0 ? (
            <section className="mt-8">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-zinc-200 bg-zinc-50/60 px-5 py-3.5 text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/30 dark:text-zinc-400">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                  {isZh ? '价格来源与相关套餐' : 'Pricing sources & related plans'}
                </span>
                <span>
                  {isZh
                    ? '暂无独立映射的数据库套餐行；完整官方单价与来源链接已汇总在上方「价格与核验」。'
                    : 'No separate database plan rows mapped yet; verified official rates and source links are summarized above.'}
                </span>
              </div>
            </section>
          ) : (
        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <Card className="min-w-0 gap-4 py-5">
            <CardHeader className="pb-0">
              <CardTitle className="text-base">{isZh ? '价格来源与用量单位' : 'Pricing sources and usage units'}</CardTitle>
            </CardHeader>
            <CardContent>
              {usagePrices.length === 0 ? (
                <p className="text-sm text-zinc-500">
                  {isZh ? '暂无结构化价格来源行；当前只展示官方计价单位和顶部来源链接。' : 'No structured pricing reference row yet; showing official pricing unit and source links above.'}
                </p>
              ) : (
                <div className="space-y-3">
                  {usagePrices.map((price) => (
                    <div key={price.id} className="rounded-lg border border-zinc-200/80 bg-zinc-50/50 p-3.5 text-sm dark:border-zinc-800 dark:bg-zinc-900/40">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="font-medium text-zinc-700 dark:text-zinc-200">{price.price_kind}:</span>
                        <span className="shrink-0 font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                          {price.price == null ? (isZh ? '见官方来源' : 'See official source') : formatMoney(price.price, price.currency)} / {price.unit}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-3 text-xs text-zinc-500">
                        <span>{price.provider_name}{price.plan_name ? ` · ${price.plan_name}` : ''}</span>
                        {price.source_url && <a className="text-blue-600 hover:underline dark:text-blue-400" href={price.source_url} target="_blank" rel="noreferrer">{isZh ? '价格来源' : 'Price source'}</a>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="min-w-0 gap-4 py-5">
            <CardHeader className="pb-0">
              <CardTitle className="text-base">{isZh ? '相关套餐' : 'Related plans'}</CardTitle>
            </CardHeader>
            <CardContent>
              {plans.length === 0 ? (
                <p className="text-sm text-zinc-500">
                  {isZh ? '暂无已映射套餐；当前展示官方按量单价与来源链接。' : 'No mapped subscription plan yet; showing verified pay-as-you-go rates above.'}
                </p>
              ) : (
                <div className="space-y-3">
                  {plans.map((plan) => (
                    <div key={plan.id} className="rounded-lg border border-zinc-200/80 bg-zinc-50/50 p-3.5 text-sm dark:border-zinc-800 dark:bg-zinc-900/40">
                      <div className="flex items-baseline justify-between gap-3">
                        <div className="font-semibold text-zinc-950 dark:text-zinc-50">{plan.name}</div>
                        <div className="shrink-0 font-semibold tabular-nums">
                          {plan.is_contact_sales
                            ? (isZh ? '联系销售' : 'Contact sales')
                            : plan.price == null
                              ? (isZh ? '见官方价格来源' : 'See official pricing source')
                              : `${formatMoney(plan.price, plan.currency)} ${plan.price_unit ?? ''}`}
                        </div>
                      </div>
                      <div className="mt-1 text-xs text-zinc-500">{plan.provider_name} · {plan.tier ?? 'plan'}</div>
                      {plan.included_usage_unit && (
                        <div className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{plan.included_usage_amount ?? '—'} {plan.included_usage_unit}</div>
                      )}
                      <div className="mt-2">
                        <PlanCoverage coverage={plan.third_party_coverage} note={plan.third_party_coverage_note} locale={locale} />
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                        {plan.source === 'manual' && (
                          <Badge variant="outline">{isZh ? '人工核验引用' : 'manual reference'}</Badge>
                        )}
                        {plan.last_verified && (
                          <span>{isZh ? '核验' : 'Verified'}: {plan.last_verified.slice(0, 10)}</span>
                        )}
                        {plan.notes?.match(/Source: (https:\/\/\S+)/)?.[1] && (
                          <a className="inline-flex items-center gap-1 text-blue-600 hover:underline dark:text-blue-400" href={plan.notes.match(/Source: (https:\/\/\S+)/)?.[1]} target="_blank" rel="noreferrer">
                            {isZh ? '官方价格来源' : 'Official pricing source'}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </section>
          )
        )}
      </main>
    </div>
  );
}
