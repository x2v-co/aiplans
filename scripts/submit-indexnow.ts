import { pathToFileURL } from 'node:url';
import type { GroupedProduct } from '../src/lib/grouped-products';
import type { ListedPlan } from '../src/lib/plans';

export const INDEXNOW_HOST = 'aiplans.dev';
export const INDEXNOW_KEY = 'b1f0d17ebd1d1720cc80f2ede4b03770';
export const INDEXNOW_ORIGIN = `https://${INDEXNOW_HOST}`;
const LOCALES = ['en', 'zh'] as const;

export const RESEARCH_PATHS = [
  '/en/guides',
  '/zh/guides',
  '/en/guides/openai-api-pricing',
  '/zh/guides/openai-api-pricing',
  '/en/guides/glm-chatglm-api-pricing',
  '/zh/guides/glm-chatglm-api-pricing',
  '/en/guides/claude-anthropic-pricing',
  '/zh/guides/claude-anthropic-pricing',
  '/en/guides/grok-pricing',
  '/zh/guides/grok-pricing',
  '/en/guides/kimi-api-pricing',
  '/zh/guides/kimi-api-pricing',
  '/en/guides/cursor-x-subscription-pricing',
  '/zh/guides/cursor-x-subscription-pricing',
  '/en/guides/codex-pro-200-quota-benchmark',
  '/zh/guides/codex-pro-200-quota-benchmark',
  '/en/guides/claude-pro-opus-5-5-quota',
  '/zh/guides/claude-pro-opus-5-5-quota',
  '/en/guides/deepseek-subscription',
  '/zh/guides/deepseek-subscription',
  '/en/guides/llm-document-parsing-token-cost',
  '/zh/guides/llm-document-parsing-token-cost',
  '/en/guides/china-ai-api-providers-guide',
  '/zh/guides/china-ai-api-providers-guide',
  '/en/guides/ai-coding-subscriptions-china',
  '/zh/guides/ai-coding-subscriptions-china',
  '/en/guides/gemini-api-pricing',
  '/zh/guides/gemini-api-pricing',
  '/en/guides/openrouter-pricing-guide',
  '/zh/guides/openrouter-pricing-guide',
  '/en/guides/mcp-agent-api-cost-guide',
  '/zh/guides/mcp-agent-api-cost-guide',
  '/en/calculator',
  '/zh/calculator',
  '/en/calculator/rag-document-qa',
  '/zh/calculator/rag-document-qa',
  '/en/calculator/pdf-summarization',
  '/zh/calculator/pdf-summarization',
  '/en/calculator/coding-agent',
  '/zh/calculator/coding-agent',
  '/en/calculator/customer-support-bot',
  '/zh/calculator/customer-support-bot',
  '/en/calculator/batch-translation',
  '/zh/calculator/batch-translation',
  '/en/calculator/china-api-cost',
  '/zh/calculator/china-api-cost',
  '/en/calculator/mcp-agent-workflow',
  '/zh/calculator/mcp-agent-workflow',
  '/en/calculator/ocr-pdf-extraction',
  '/zh/calculator/ocr-pdf-extraction',
  '/en/quota-bench',
  '/zh/quota-bench',
  '/en/quota-bench/claude-pro',
  '/zh/quota-bench/claude-pro',
  '/en/quota-bench/google-ai-ultra-5x',
  '/zh/quota-bench/google-ai-ultra-5x',
  '/en/quota-bench/codex-pro-200',
  '/zh/quota-bench/codex-pro-200',
  '/en/quota-bench/volcengine-pro',
  '/zh/quota-bench/volcengine-pro',
  '/en/quota-bench/cursor-ultra-legacy',
  '/zh/quota-bench/cursor-ultra-legacy',
  '/en/compare/models',
  '/zh/compare/models',
  '/en/compare/plans',
  '/zh/compare/plans',
  '/en/reports/api-price-index',
  '/zh/reports/api-price-index',
  '/en/api-pricing',
  '/zh/api-pricing',
] as const;

export function normalizeIndexNowUrl(value: string): string {
  const url = new URL(value, INDEXNOW_ORIGIN);
  if (url.protocol !== 'https:' || url.hostname !== INDEXNOW_HOST) {
    throw new Error(`IndexNow URL must use https:// on ${INDEXNOW_HOST}: ${value}`);
  }
  url.hash = '';
  return url.toString();
}

export async function buildDynamicComparisonPaths(
  products: GroupedProduct[],
  plans: readonly ListedPlan[],
): Promise<string[]> {
  const [
    { generateWhitelistModelPairs },
    { generateWhitelistProviderPairs },
    { generateWhitelistPlanPairs },
  ] = await Promise.all([
    import('../src/lib/compare-model-pairs'),
    import('../src/lib/compare-provider-pairs'),
    import('../src/lib/compare-plan-pairs'),
  ]);
  const paths: string[] = [];

  for (const pair of generateWhitelistModelPairs(products)) {
    for (const locale of LOCALES) {
      paths.push(`/${locale}/compare/models/${pair.pairSlug}`);
    }
  }

  for (const pair of generateWhitelistProviderPairs(products)) {
    for (const locale of LOCALES) {
      paths.push(`/${locale}/compare/providers/${pair.pairSlug}`);
    }
  }

  for (const pair of generateWhitelistPlanPairs(plans)) {
    for (const locale of LOCALES) {
      paths.push(`/${locale}/compare/subscriptions/${pair.pairSlug}`);
    }
  }

  return paths;
}

export async function collectIndexNowUrls(options?: {
  requested?: string[];
  products?: GroupedProduct[];
  plans?: readonly ListedPlan[];
  includeDynamicFromDb?: boolean;
  onDbUsed?: () => void;
}): Promise<string[]> {
  const requested = options?.requested ?? [];
  if (requested.length > 0) {
    return [...new Set(requested.map(normalizeIndexNowUrl))];
  }

  let dynamicPaths: string[] = [];
  if (options?.products || options?.plans) {
    dynamicPaths = await buildDynamicComparisonPaths(options.products ?? [], options.plans ?? []);
  } else if (options?.includeDynamicFromDb !== false && process.env.DATABASE_URL) {
    options?.onDbUsed?.();
    try {
      const [{ getGroupedProducts }, { getPlans }] = await Promise.all([
        import('../src/lib/grouped-products'),
        import('../src/lib/plans'),
      ]);
      const [products, plans] = await Promise.all([
        getGroupedProducts('llm'),
        getPlans({ includeModels: true }),
      ]);
      dynamicPaths = await buildDynamicComparisonPaths(products, plans);
    } catch (err) {
      console.warn('IndexNow: skipping dynamic DB comparison pairs:', err instanceof Error ? err.message : err);
    }
  }

  return [...new Set([...RESEARCH_PATHS, ...dynamicPaths].map(normalizeIndexNowUrl))];
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const requested = args.filter((arg) => arg !== '--dry-run');
  let usedDb = false;

  try {
    const urlList = await collectIndexNowUrls({
      requested,
      onDbUsed: () => {
        usedDb = true;
      },
    });

    if (urlList.length === 0 || urlList.length > 10_000) {
      throw new Error(`IndexNow requires between 1 and 10,000 URLs; received ${urlList.length}`);
    }

    if (dryRun) {
      console.log(`[dry-run] Would submit ${urlList.length} URLs to IndexNow:`);
      for (const url of urlList) console.log(`  ${url}`);
      return;
    }

    const response = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: INDEXNOW_HOST,
        key: INDEXNOW_KEY,
        keyLocation: `${INDEXNOW_ORIGIN}/${INDEXNOW_KEY}.txt`,
        urlList,
      }),
    });

    const body = await response.text();
    if (!response.ok) {
      throw new Error(`IndexNow returned ${response.status}: ${body || response.statusText}`);
    }

    console.log(`IndexNow accepted ${urlList.length} URLs (${response.status}).`);
  } finally {
    if (usedDb) {
      const { sql } = await import('../src/lib/db');
      await sql.end({ timeout: 5 });
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
