import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CalculatorView from '../calculator-view';
import { getServerAffiliateConfig } from '@/lib/affiliate-links';
import {
  getCalculatorScenario,
  scenarioToCalculatorInitialState,
} from '@/lib/calculator-scenarios';
import { getGroupedProducts } from '@/lib/grouped-products';
import { decodeSlugParam } from '@/lib/route-params';
import {
  breadcrumbList,
  buildMetadata,
  faqPage,
  jsonLd,
  SITE_NAME,
  SITE_URL,
  type Locale,
} from '@/lib/seo';

export const revalidate = 300;

export function generateStaticParams() {
  return [];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; scenario: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale, scenario: rawScenario } = await params;
  const decoded = decodeSlugParam(rawScenario);
  const scenario = getCalculatorScenario(decoded);
  if (!scenario) notFound();

  const locale: Locale = rawLocale === 'zh' ? 'zh' : 'en';
  return buildMetadata({
    locale,
    path: `/calculator/${scenario.slug}`,
    title: {
      en: `${scenario.title.en} | ${SITE_NAME}`,
      zh: `${scenario.title.zh} | ${SITE_NAME}`,
    },
    description: scenario.metaDescription,
  });
}

export default async function CalculatorScenarioPage({
  params,
}: {
  params: Promise<{ locale: string; scenario: string }>;
}) {
  const { locale: rawLocale, scenario: rawScenario } = await params;
  const decoded = decodeSlugParam(rawScenario);
  const scenario = getCalculatorScenario(decoded);
  if (!scenario) notFound();

  const locale: Locale = rawLocale === 'zh' ? 'zh' : 'en';
  const products = await getGroupedProducts('llm');
  const initialState = scenarioToCalculatorInitialState(scenario, products);

  const crumbs = breadcrumbList([
    { name: locale === 'zh' ? '首页' : 'Home', url: `${SITE_URL}/${locale}` },
    { name: locale === 'zh' ? 'API 成本计算器' : 'API cost calculator', url: `${SITE_URL}/${locale}/calculator` },
    { name: scenario.h1[locale], url: `${SITE_URL}/${locale}/calculator/${scenario.slug}` },
  ]);

  const faqs = scenario.faqs.map((faq) => ({
    question: faq.question[locale],
    answer: faq.answer[locale],
  }));

  const application = jsonLd({
    '@type': 'WebApplication',
    name: scenario.h1[locale],
    description: scenario.metaDescription[locale],
    url: `${SITE_URL}/${locale}/calculator/${scenario.slug}`,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Any',
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
  });

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: crumbs }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: application }} />
      {faqs.length > 0 && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqPage(faqs) }} />
      )}
      <CalculatorView
        locale={locale}
        products={products}
        initialState={initialState}
        affiliateConfig={getServerAffiliateConfig()}
        scenario={scenario}
      />
    </>
  );
}
