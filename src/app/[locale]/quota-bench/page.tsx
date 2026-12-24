import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import SiteHeader from '@/components/SiteHeader';
import { codexQuotaFaq, CODEX_QUOTA_DATE } from '@/lib/codex-pro200';
import { buildMetadata, faqPage, type Locale } from '@/lib/seo';
import { claudeProQuotaFaq } from '@/lib/claude-pro-opus55';
import { googleAiUltraQuotaFaq } from '@/lib/google-ai-ultra-5x';
import { GuideDates } from '@/components/guide-summary-card';
import { QuotaLeaderboard } from '@/components/quota-leaderboard';
import { QuotaBudgetCalculator, type CalculatorSeedPlan } from '@/components/quota-budget-calculator';
import { FeaturedSubscriptionPairs } from '@/components/featured-subscription-pairs';
import { getCachedWhitelistPlanPairs } from '@/lib/compare-plan-pairs-cache';
import { QUOTA_BENCH_SPOKES } from '@/lib/quota-bench-spokes';
import { QUOTA_LEADER_ROWS, QUOTA_LEADERBOARD_PUBLISHED_AT, QUOTA_LEADERBOARD_UPDATED_AT } from '@/lib/quota-leaderboard';
import type { PaygChannelInput } from '@/lib/quota/calculator';

export const revalidate = 300;

export function generateStaticParams() {
  return [];
}

const HIGHLIGHTS = {
  zh: [
    '月费倍数前五：Claude Pro（$20）约 42–70×（≈ $800–1,390/月）；X Ultra（$200）约 33×（≈ $6,500/月）；Codex Pro 200（$200）约 27×（≈ $5,300/月）；Google AI Ultra (5x)（$99.99，Neon）约 26×（$600/周）；火山方舟 Pro（¥200）约 22×（≈ $640/月）。',
    '换算口径：仅火山方舟 Pro 实测原生月窗口；Claude Pro、X Ultra、Codex Pro 200 与 Google AI Ultra (5x) 月额度按周 × 4.35 粗估。',
    '限制说明：Google AI Ultra (5x) 的 Neon（26×）与 Carbon（8.7×）共用同一 Gemini 池不可相加；旧套餐 Cursor Ultra 仅池①入算（15×）。均为 x2v 按公开 API 标价折算的有条件实测，非官方额度。',
  ],
  en: [
    'Top fee multiples: Claude Pro ($20) ~42–70× (≈ $800–1,390/mo); X Ultra ($200) ~33× (≈ $6,500/mo); Codex Pro 200 ($200) ~27× (≈ $5,300/mo); Google AI Ultra (5x) ($99.99, Neon) ~26× ($600/wk); Volcengine Pro (CNY 200) ~22× (≈ $640/mo).',
    'Conversion basis: only Volcengine Pro has a native monthly measurement; Claude Pro, X Ultra, Codex Pro 200 and Google AI Ultra (5x) project monthly values via week × 4.35 (rough).',
    'Key caveats: Google AI Ultra (5x) Neon (26×) and Carbon (8.7×) share one Gemini pool (non-additive); legacy Cursor Ultra counts Pool 1 only (15×). All figures are x2v conditional measurements at API list price, not official allowances.',
  ],
};

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return buildMetadata({
    locale: locale === 'zh' ? 'zh' : 'en', path: '/quota-bench',
    title: { zh: '订阅额度排行（月费倍数）与实测报告 | aiplans', en: 'Subscription quota leaderboard (fee multiple) and measurements | aiplans' },
    description: {
      zh: `订阅额度月费倍数排行（Claude Pro、X Ultra、Codex Pro 200、Google AI Ultra 5x、火山方舟 Pro）。含 Google AI Ultra (5x) Antigravity Gemini 池实测（Neon $600/周、Carbon $200/周）及 Codex Pro 200 复测（${CODEX_QUOTA_DATE}）。`,
      en: `Quota leaderboard by fee multiple (Claude Pro, X Ultra, Codex Pro 200, Google AI Ultra 5x, Volcengine Pro). Includes Google AI Ultra (5x) Antigravity Gemini pool measurements (Neon $600/wk, Carbon $200/wk) and Codex Pro 200 weekly retest (${CODEX_QUOTA_DATE}).`,
    },
  });
}

export default async function QuotaBenchPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const zh = locale === 'zh';
  const lang: Locale = zh ? 'zh' : 'en';
  const faqs = [codexQuotaFaq(locale), googleAiUltraQuotaFaq(locale), claudeProQuotaFaq(locale)];
  const featuredSubscriptionPairs = await getCachedWhitelistPlanPairs(6);

  const toc = zh
    ? [
      { href: '#leaderboard', label: '月费倍数排行榜' },
      { href: '#calculator', label: '预算与盈亏平衡计算器' },
      { href: '#reports', label: '各套餐实测报告' },
      { href: '#faq', label: '常见问题与评测规则' },
      { href: '#pairs', label: '热门套餐对比' },
    ]
    : [
      { href: '#leaderboard', label: 'Leaderboard' },
      { href: '#calculator', label: 'Budget Calculator' },
      { href: '#reports', label: 'Plan Reports' },
      { href: '#faq', label: 'FAQ & Method' },
      { href: '#pairs', label: 'Plan Comparisons' },
    ];

  // Assemble per-plan measured window ranges from existing verified QUOTA_LEADER_ROWS (no invented numbers).
  const planMap = new Map<string, CalculatorSeedPlan>();
  for (const row of QUOTA_LEADER_ROWS) {
    if (!row.tierVerified || row.feeUsdMonthly === null) continue;
    const key = `${row.plan}::${row.model}`;
    const existing = planMap.get(key) ?? {
      planSlug: row.id.replace(/-(5h|week|month)(?:-|$)/, '-'),
      planName: row.plan,
      providerName: row.plan.split(' ')[0] ?? row.plan,
      servedModel: row.model,
      scenarioId: row.mix,
      monthlyFeeUsd: row.feeUsdMonthly,
      allowOverageApi: true,
      knownActiveWindows: [],
      measuredWindowUsd: {},
    };
    const wKey = row.window === 'week' ? 'weekly' : row.window === 'month' ? 'monthly' : '5h';
    if (!row.derivedFromWeek) {
      existing.measuredWindowUsd[wKey] = { low: row.usd.low, high: row.usd.high };
      if (!existing.knownActiveWindows.includes(wKey)) {
        existing.knownActiveWindows.push(wKey);
      }
    }
    planMap.set(key, existing);
  }
  const calculatorPlans = Array.from(planMap.values()).filter((p) => Object.keys(p.measuredWindowUsd).length > 0);
  const referenceChannels: PaygChannelInput[] = [
    {
      providerSlug: 'reference-official-list',
      providerName: zh ? '公开标价参考基线 ($3/$0.3/$3.75/$15)' : 'Official list-price reference ($3/$0.3/$3.75/$15)',
      modelSlug: 'reference',
      prices: { input: 3, cacheRead: 0.3, cacheWrite: 3.75, cacheWriteBasis: '5m_ttl', output: 15 },
      verifiedAt: QUOTA_LEADERBOARD_UPDATED_AT,
      sourceUrl: 'https://aiplans.dev/en/api-pricing',
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqPage(faqs) }} />
      <SiteHeader locale={locale} />
      <main className="container mx-auto max-w-5xl px-4 py-10">
        <h1 className="text-3xl font-bold tracking-tight">
          {zh ? '订阅额度排行：月费能换多少 API 用量' : 'Subscription quota leaderboard: API value per dollar of fee'}
        </h1>
        <GuideDates publishedAt={QUOTA_LEADERBOARD_PUBLISHED_AT} updatedAt={QUOTA_LEADERBOARD_UPDATED_AT} locale={lang} />

        <nav aria-label={zh ? '页内导航' : 'On this page'} className="mt-4 flex flex-wrap gap-2">
          {toc.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-zinc-100"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div
          className="mt-4 mb-6 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm leading-6 dark:border-emerald-900 dark:bg-emerald-950/30"
          data-testid="quota-bench-conclusion"
        >
          <ul className="space-y-1.5 text-zinc-800 dark:text-zinc-200">
            {HIGHLIGHTS[lang].map((line) => (
              <li key={line} className="flex gap-2">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        <section id="leaderboard" className="scroll-mt-20">
          <QuotaLeaderboard locale={locale} />
        </section>

        <QuotaBudgetCalculator
          locale={locale}
          seedPlans={calculatorPlans}
          referenceChannels={referenceChannels}
        />

        <section id="reports" className="mt-10 scroll-mt-20">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-semibold tracking-tight">
              {zh ? '各套餐独立实测报告' : 'Individual plan measurement reports'}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {zh ? '点击进入单品完整账本、窗口明细与方法口径' : 'Open each plan for full token ledgers, window breakdowns and methodology'}
            </p>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {QUOTA_BENCH_SPOKES.map((spoke) => (
              <article
                key={spoke.slug}
                id={spoke.legacyAnchorId}
                className="flex scroll-mt-20 flex-col rounded-xl border border-zinc-200/80 bg-white p-5 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
                      <Link href={`/${locale}/quota-bench/${spoke.slug}`} className="hover:text-blue-600 dark:hover:text-blue-400">
                        {spoke.planName[lang]}
                      </Link>
                    </h3>
                    <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      {spoke.feeLabel[lang]} · {spoke.modelSummary}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
                    {spoke.multipleLabel[lang]}
                  </span>
                </div>
                <p className="mt-3 text-sm font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                  {spoke.headlineValue[lang]}
                </p>
                <p className="mt-1.5 flex-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                  {spoke.summary[lang]}
                </p>
                <div className="mt-4 flex items-center justify-between gap-3 border-t border-zinc-100 pt-3 text-xs dark:border-zinc-800/80">
                  <time dateTime={spoke.date} className="tabular-nums text-zinc-500">
                    {spoke.date}
                  </time>
                  <Link
                    href={`/${locale}/quota-bench/${spoke.slug}`}
                    className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline dark:text-blue-400"
                  >
                    {zh ? '查看完整实测报告' : 'Full report'}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </article>
            ))}

            <article className="flex flex-col rounded-xl border border-zinc-200/80 bg-white p-5 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
                    <Link href={`/${locale}/guides/cursor-x-subscription-pricing`} className="hover:text-blue-600 dark:hover:text-blue-400">
                      X Subscription Ultra
                    </Link>
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    {zh ? '$200 / 月 · grok-4.7-medium (Cursor CLI)' : '$200 / mo · grok-4.7-medium (Cursor CLI)'}
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
                  {zh ? '约 33×' : '~33×'}
                </span>
              </div>
              <p className="mt-3 text-sm font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                {zh ? '≈ $1,500 / 周（≈ $6,500 / 月）' : '≈ $1,500 / wk (≈ $6,500 / mo)'}
              </p>
              <p className="mt-1.5 flex-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                {zh
                  ? '基于 Cursor CLI 58 次 grok-4.7-medium 调用拟合周池，Grok / Grok Bot / Cursor 共享额度。'
                  : 'Fitted from 58 Cursor CLI calls to grok-4.7-medium; shared weekly pool across Grok, Grok Bot and Cursor.'}
              </p>
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-zinc-100 pt-3 text-xs dark:border-zinc-800/80">
                <time dateTime="2026-11-05" className="tabular-nums text-zinc-500">
                  2026-11-05
                </time>
                <Link
                  href={`/${locale}/guides/cursor-x-subscription-pricing`}
                  className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  {zh ? '查看指南与测算' : 'Read pricing guide'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          </div>
        </section>

        <section id="faq" className="mt-10 scroll-mt-20 space-y-3">
          <h2 className="text-xl font-semibold tracking-tight">
            {zh ? '常见问题与评测规则' : 'FAQ & measurement policy'}
          </h2>

          {faqs.map((item) => (
            <details
              key={item.question}
              className="rounded-xl border border-zinc-200/80 bg-white px-5 py-3.5 dark:border-zinc-800 dark:bg-zinc-950"
            >
              <summary className="cursor-pointer text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                {item.question}
              </summary>
              <p className="mt-2.5 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
                {item.answer}
              </p>
            </details>
          ))}

          <details
            className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-5 py-3.5 dark:border-zinc-800 dark:bg-zinc-900/40"
            aria-label={zh ? '默认评测规则' : 'Default measurement policy'}
          >
            <summary className="cursor-pointer text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              {zh ? '默认评测规则：所有可用周期，同轮实测' : 'Default measurement policy: measure all available windows in the same run'}
            </summary>
            <p className="mt-2.5 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              {zh
                ? '后续评测同时记录所有可读取的额度窗口，共用同一批 token 账本，分别计算 5 小时、日、周、月等周期。优先提高短周期和周额度精度；月等长周期保留粗估及误差说明。'
                : 'Future runs record every readable allowance window using one token ledger, estimating five-hour, daily, weekly and monthly limits separately. Short and weekly windows take priority for precision; longer windows retain rough estimates with uncertainty.'}
            </p>
            <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              {zh
                ? '每批结束后复读额度，遇到重置分段计算。无法读取或变化不足时明确标注，不跨窗口推算。结果保留模型和输入、输出、缓存配比；舍入区间不代表整体准确率。数据、报告与套餐卡片同步更新。'
                : 'Recheck meters after each batch and split intervals at resets. Mark unavailable or insufficient signals explicitly; do not scale limits by elapsed time. Preserve the model and input, output and cache mix; rounding bounds do not express overall accuracy. Publish data, reports and plan-card results together.'}
            </p>
          </details>
        </section>

        <div id="pairs" className="scroll-mt-20">
          <FeaturedSubscriptionPairs locale={locale} pairs={featuredSubscriptionPairs} />
        </div>
      </main>
    </>
  );
}
