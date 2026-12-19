import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import SiteHeader from '@/components/SiteHeader';
import { ClaudeProQuota } from '@/components/claude-pro-quota';
import { GoogleAiUltraQuota } from '@/components/google-ai-ultra-quota';
import { QuotaBenchResults } from '@/components/quota-bench-results';
import { GuideDates } from '@/components/guide-summary-card';
import { splitFaqParagraphs, splitNotePrefix } from '@/components/quota-note-grid';
import { claudeProQuotaFaq } from '@/lib/claude-pro-opus55';
import { codexQuotaFaq } from '@/lib/codex-pro200';
import { googleAiUltraQuotaFaq } from '@/lib/google-ai-ultra-5x';
import { getQuotaBenchSpoke, QUOTA_BENCH_SPOKES, QUOTA_BENCH_SPOKE_SLUGS } from '@/lib/quota-bench-spokes';
import { breadcrumbList, buildMetadata, faqPage, SITE_URL, type Locale } from '@/lib/seo';

export const revalidate = 300;

export function generateStaticParams() {
  return QUOTA_BENCH_SPOKE_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  const spoke = getQuotaBenchSpoke(slug);
  if (!spoke) notFound();
  return buildMetadata({
    locale: (locale === 'zh' ? 'zh' : 'en') as Locale,
    path: `/quota-bench/${spoke.slug}`,
    title: spoke.title,
    description: spoke.description,
  });
}

function spokeFaq(slug: string, locale: string) {
  if (slug === 'claude-pro') return claudeProQuotaFaq(locale);
  if (slug === 'google-ai-ultra-5x') return googleAiUltraQuotaFaq(locale);
  if (slug === 'codex-pro-200') return codexQuotaFaq(locale);
  return null;
}

export default async function QuotaBenchSpokePage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  const spoke = getQuotaBenchSpoke(slug);
  if (!spoke) notFound();

  const zh = locale === 'zh';
  const lang: Locale = zh ? 'zh' : 'en';
  const faq = spokeFaq(spoke.slug, locale);
  const crumbs = breadcrumbList([
    { name: zh ? '首页' : 'Home', url: `${SITE_URL}/${lang}` },
    { name: zh ? '订阅额度排行' : 'Quota Leaderboard', url: `${SITE_URL}/${lang}/quota-bench` },
    { name: spoke.planName[lang], url: `${SITE_URL}/${lang}/quota-bench/${spoke.slug}` },
  ]);
  const siblings = QUOTA_BENCH_SPOKES.filter((entry) => entry.slug !== spoke.slug);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: crumbs }} />
      {faq && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqPage([faq]) }} />}
      <SiteHeader locale={locale} />
      <main className="container mx-auto max-w-5xl px-4 py-10">
        <Link
          href={`/${locale}/quota-bench`}
          className="inline-flex items-center gap-2 text-sm text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          <ArrowLeft className="h-4 w-4" />
          {zh ? '返回订阅额度总榜' : 'Back to quota leaderboard'}
        </Link>

        <header className="mt-6">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {spoke.planName[lang]} · {zh ? '额度实测报告' : 'Quota Measurement Report'}
          </h1>
          <GuideDates publishedAt={spoke.date} updatedAt={spoke.date} locale={lang} />
          <p className="mt-4 max-w-3xl text-sm leading-6 text-zinc-600 dark:text-zinc-300">
            {spoke.summary[lang]}
          </p>

          <dl className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/50">
              <dt className="text-xs text-zinc-500 dark:text-zinc-400">{zh ? '订阅月费' : 'Monthly fee'}</dt>
              <dd className="mt-1 text-base font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">{spoke.feeLabel[lang]}</dd>
            </div>
            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/50">
              <dt className="text-xs text-zinc-500 dark:text-zinc-400">{zh ? '实测月费倍数' : 'Measured fee multiple'}</dt>
              <dd className="mt-1 text-base font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">{spoke.multipleLabel[lang]}</dd>
            </div>
            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/50">
              <dt className="text-xs text-zinc-500 dark:text-zinc-400">{zh ? 'API 折合核心值' : 'Headline API value'}</dt>
              <dd className="mt-1 text-base font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">{spoke.headlineValue[lang]}</dd>
            </div>
          </dl>
        </header>

        <section className="mt-8 space-y-4">
          <h2 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            {zh ? '实测数据与账本' : 'Measured data & ledger'}
          </h2>
          {spoke.reportSource.kind === 'claude-pro' && (
            <div className="rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
              <ClaudeProQuota locale={locale} />
            </div>
          )}
          {spoke.reportSource.kind === 'google-ai-ultra-5x' && (
            <div className="rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
              <GoogleAiUltraQuota locale={locale} />
            </div>
          )}
          {spoke.reportSource.kind === 'bench-record' && (
            <QuotaBenchResults locale={locale} recordId={spoke.reportSource.recordId} />
          )}
        </section>

        {faq && (
          <details className="mt-8 rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-5 dark:border-zinc-800 dark:bg-zinc-900/40">
            <summary className="cursor-pointer text-base font-semibold text-zinc-950 dark:text-zinc-50">
              {faq.question}
            </summary>
            <div className="mt-3 space-y-2.5 border-t border-zinc-200/70 pt-3 text-sm leading-6 text-zinc-600 dark:border-zinc-800 dark:text-zinc-300">
              {splitFaqParagraphs(faq.answer).map((para) => {
                const { label, body } = splitNotePrefix(para);
                return (
                  <p key={para}>
                    {label ? (
                      <>
                        <strong className="font-semibold text-zinc-900 dark:text-zinc-100">{label}:</strong>{' '}
                        {body}
                      </>
                    ) : (
                      para
                    )}
                  </p>
                );
              })}
            </div>
          </details>
        )}

        {spoke.relatedGuide && (
          <div className="mt-6">
            <Link
              href={`/${locale}${spoke.relatedGuide.path}`}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              {spoke.relatedGuide.label[lang]}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}

        <section className="mt-10 border-t border-zinc-200/80 pt-8 dark:border-zinc-800">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              {zh ? '其他订阅额度实测报告' : 'Other measured subscription quota reports'}
            </h2>
            <Link
              href={`/${locale}/quota-bench`}
              className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              {zh ? '查看全部总榜' : 'View full leaderboard'}
            </Link>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {siblings.map((item) => (
              <Link
                key={item.slug}
                href={`/${locale}/quota-bench/${item.slug}`}
                className="group rounded-xl border border-zinc-200/80 bg-white p-4 transition-colors hover:border-blue-300 hover:bg-blue-50/30 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-blue-800 dark:hover:bg-blue-950/20"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-zinc-950 group-hover:text-blue-600 dark:text-zinc-50 dark:group-hover:text-blue-400">
                    {item.planName[lang]}
                  </span>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-zinc-600 dark:text-zinc-300">
                    {item.multipleLabel[lang]}
                  </span>
                </div>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  {item.feeLabel[lang]} · {item.headlineValue[lang]}
                </p>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </>
  );
}
